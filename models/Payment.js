const mongoose = require('mongoose');

const PAYMENT_MODES = Object.freeze(['CASH', 'BANK_TRANSFER', 'UPI', 'CHEQUE', 'RAZORPAY', 'OTHER']);

const allocationSchema = new mongoose.Schema(
  {
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
  },
  { _id: false }
);

const paymentSchema = new mongoose.Schema(
  {
    receiptNo: { type: String, required: true, unique: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    paymentDate: { type: Date, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    mode: { type: String, enum: PAYMENT_MODES, required: true },
    referenceNo: { type: String, trim: true, maxlength: 120, default: '' },
    allocations: { type: [allocationSchema], default: [] },
    unallocatedPaise: { type: Number, required: true, min: 0 },
    status: { type: String, enum: ['RECORDED', 'REVERSED'], default: 'RECORDED' },
    reverseReason: { type: String, trim: true, maxlength: 500, default: '' },
    idempotencyKey: { type: String, trim: true, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  }
);

paymentSchema.index({ customerId: 1, paymentDate: -1 });
paymentSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const Payment = mongoose.model('Payment', paymentSchema);

module.exports = { Payment, PAYMENT_MODES };
