const mongoose = require('mongoose');

const trackingConsentSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    version: { type: Number, required: true },
    accepted: { type: Boolean, required: true },
    acceptedAt: { type: Date, default: null },
    withdrawnAt: { type: Date, default: null },
    deviceInfo: { type: String, trim: true, maxlength: 255, default: '' },
  },
  { timestamps: true, versionKey: false }
);

trackingConsentSchema.index({ userId: 1, version: 1 }, { unique: true });

const TrackingConsent = mongoose.model('TrackingConsent', trackingConsentSchema);

module.exports = { TrackingConsent };
