const mongoose = require('mongoose');

const VIDEO_STATUSES = Object.freeze([
  'PENDING',
  'READY',
  'SCHEDULED',
  'CONNECTED',
  'COMPLETED',
  'MISSED',
  'ABANDONED',
  'CANCELLED',
  'EXPIRED',
  'FAILED',
  'UNCONFIRMED',
]);

const VIDEO_PURPOSES = Object.freeze(['DEMO', 'SUPPORT']);
const VIDEO_MODES = Object.freeze(['INSTANT', 'SCHEDULED', 'INVITE']);

const videoSessionSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    purpose: { type: String, enum: VIDEO_PURPOSES, required: true },
    mode: { type: String, enum: VIDEO_MODES, required: true },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: VIDEO_STATUSES, default: 'PENDING' },
    provider: {
      customerId: { type: String, default: null },
      joinUrl: { type: String, default: null, select: false },
      webhookUserId: { type: String, default: null },
    },
    mobile: { type: String, required: true, trim: true },
    scheduledAt: { type: Date, default: null },
    openKey: { type: String, default: undefined }, // customerId while INSTANT session is open
    providerCancelConfirmed: { type: Boolean, default: false },
    providerCancelConfirmedAt: { type: Date, default: null },
    providerCancelConfirmedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    call: {
      connectedAt: { type: Date, default: null },
      completedAt: { type: Date, default: null },
      durationRaw: { type: String, default: null },
      agentName: { type: String, default: null },
      agentEmail: { type: String, default: null },
    },
    rating: { type: Number, min: 1, max: 5, default: null },
    ratingComment: { type: String, trim: true, maxlength: 1000, default: '' },
    idempotencyKey: { type: String, trim: true, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    history: [
      {
        status: { type: String, enum: VIDEO_STATUSES, required: true },
        at: { type: Date, default: Date.now },
        source: { type: String, enum: ['USER', 'WEBHOOK', 'JOB'], default: 'USER' },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

videoSessionSchema.index({ customerId: 1, createdAt: -1 });
videoSessionSchema.index({ status: 1, scheduledAt: 1 });
videoSessionSchema.index({ mobile: 1, status: 1 });
videoSessionSchema.index({ openKey: 1 }, { unique: true, sparse: true });
videoSessionSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const VideoSession = mongoose.model('VideoSession', videoSessionSchema);
module.exports = { VideoSession, VIDEO_STATUSES, VIDEO_PURPOSES, VIDEO_MODES };
