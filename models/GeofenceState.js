const mongoose = require('mongoose');

const geofenceStateSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    geofenceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Geofence', required: true },
    isInside: { type: Boolean, default: false },
    insideCount: { type: Number, default: 0 },
    outsideCount: { type: Number, default: 0 },
    lastPointAt: { type: Date, default: null },
    lastAlertAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

geofenceStateSchema.index({ userId: 1, geofenceId: 1 }, { unique: true });

const GeofenceState = mongoose.model('GeofenceState', geofenceStateSchema);
module.exports = { GeofenceState };
