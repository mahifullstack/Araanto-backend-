const mongoose = require('mongoose');

const ONLINE_PAYMENT_STATUSES = Object.freeze([
  'CREATING',
  'CREATED',
  'PENDING',
  'PAID',
  'FAILED',
  'EXPIRED',
  'REFUNDED',
  'PARTIALLY_REFUNDED',
]);

const onlinePaymentSchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    amountPaise: { type: Number, required: true, min: 100 },
    currency: { type: String, default: 'INR' },
    razorpayOrderId: { type: String, default: undefined },
    razorpayPaymentId: { type: String, default: undefined },
    status: { type: String, enum: ONLINE_PAYMENT_STATUSES, default: 'CREATING' },
    openKey: { type: String, default: undefined }, // invoiceId while attempt is open
    paymentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Payment', default: null },
    method: { type: String, default: '' },
    failureReason: { type: String, default: '' },
    needsReview: { type: Boolean, default: false },
    reviewReason: { type: String, default: '' },
    reviewNote: { type: String, default: '' },
    idempotencyKey: { type: String, default: null },
    history: [
      {
        status: { type: String, required: true },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

onlinePaymentSchema.index({ razorpayOrderId: 1 }, { unique: true, sparse: true });
onlinePaymentSchema.index({ razorpayPaymentId: 1 }, { unique: true, sparse: true });
onlinePaymentSchema.index({ openKey: 1 }, { unique: true, sparse: true });
onlinePaymentSchema.index({ customerId: 1, createdAt: -1 });
onlinePaymentSchema.index({ status: 1, createdAt: 1 });

const OnlinePayment = mongoose.model('OnlinePayment', onlinePaymentSchema);
module.exports = { OnlinePayment, ONLINE_PAYMENT_STATUSES };
