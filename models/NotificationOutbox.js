const mongoose = require('mongoose');

const OUTBOX_CHANNELS = Object.freeze(['PUSH', 'SMS', 'WHATSAPP']);
const OUTBOX_STATUSES = Object.freeze(['PENDING', 'SENDING', 'SENT', 'FAILED', 'DEAD', 'SKIPPED']);

const notificationOutboxSchema = new mongoose.Schema(
  {
    notificationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Notification', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    eventKey: { type: String, required: true, trim: true },
    channel: { type: String, enum: OUTBOX_CHANNELS, required: true },
    title: { type: String, default: '' },
    body: { type: String, default: '' },
    status: { type: String, enum: OUTBOX_STATUSES, default: 'PENDING' },
    attempts: { type: Number, default: 0 },
    nextAttemptAt: { type: Date, default: Date.now },
    lockedUntil: { type: Date, default: null },
    providerMessageId: { type: String, default: null },
    lastError: { type: String, default: null },
    dedupeKey: { type: String, required: true, unique: true },
  },
  { timestamps: true, versionKey: false }
);

notificationOutboxSchema.index({ status: 1, nextAttemptAt: 1 });
notificationOutboxSchema.index({ status: 1, lockedUntil: 1 });

const NotificationOutbox = mongoose.model('NotificationOutbox', notificationOutboxSchema);
module.exports = { NotificationOutbox, OUTBOX_CHANNELS, OUTBOX_STATUSES };
