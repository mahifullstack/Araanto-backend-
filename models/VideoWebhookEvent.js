const mongoose = require('mongoose');

const videoWebhookEventSchema = new mongoose.Schema(
  {
    bodyHash: { type: String, required: true, unique: true },
    event: { type: String, required: true, trim: true },
    userId: { type: String, default: null },
    phoneLast10: { type: String, default: null },
    payload: { type: mongoose.Schema.Types.Mixed, default: {} },
    matchedSessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'VideoSession', default: null },
    receivedAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

videoWebhookEventSchema.index({ matchedSessionId: 1, receivedAt: -1 });
videoWebhookEventSchema.index({ receivedAt: 1 }, { expireAfterSeconds: 90 * 24 * 60 * 60 });

const VideoWebhookEvent = mongoose.model('VideoWebhookEvent', videoWebhookEventSchema);
module.exports = { VideoWebhookEvent };
