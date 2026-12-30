const mongoose = require('mongoose');

const COD_STATUSES = Object.freeze([
  'REQUESTED',
  'APPROVED',
  'COLLECTED',
  'CONFIRMED',
  'REJECTED',
  'CANCELLED',
]);

const codRequestSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    addressSnapshot: { type: String, default: '' },
    dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch', default: null },
    challanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', default: null },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    status: { type: String, enum: COD_STATUSES, default: 'REQUESTED' },
    openKey: { type: String, default: undefined }, // invoiceId while not finished
    collectedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    collectedAt: { type: Date, default: null },
    collectedPaise: { type: Number, default: null },
    proofFile: { type: String, default: null },
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    needsReview: { type: Boolean, default: false },
    idempotencyKey: { type: String, default: null },
    history: [
      {
        status: { type: String, enum: COD_STATUSES, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

codRequestSchema.index({ openKey: 1 }, { unique: true, sparse: true });
codRequestSchema.index({ customerId: 1, createdAt: -1 });
codRequestSchema.index({ assignedTo: 1, status: 1 });

const CodRequest = mongoose.model('CodRequest', codRequestSchema);
module.exports = { CodRequest, COD_STATUSES };
