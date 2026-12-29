const mongoose = require('mongoose');
const { env } = require('../config/env');

const locationPointSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'DutySession', required: true },
    geo: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: { type: [Number], required: true }, // [lng, lat]
    },
    accuracy: { type: Number, default: null },
    speed: { type: Number, default: null },
    batteryLevel: { type: Number, default: null },
    isMocked: { type: Boolean, default: false },
    capturedAt: { type: Date, required: true },
    receivedAt: { type: Date, default: Date.now },
    clientPointId: { type: String, required: true, trim: true },
  },
  { versionKey: false }
);

locationPointSchema.index({ userId: 1, clientPointId: 1 }, { unique: true });
locationPointSchema.index({ userId: 1, capturedAt: 1 });
locationPointSchema.index({ capturedAt: 1 }, { expireAfterSeconds: env.LOCATION_RETENTION_DAYS * 86400 });

const LocationPoint = mongoose.model('LocationPoint', locationPointSchema);

module.exports = { LocationPoint };
