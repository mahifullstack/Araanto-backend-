const mongoose = require('mongoose');

const geofenceEventSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    geofenceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Geofence', required: true },
    type: { type: String, enum: ['ENTER', 'EXIT'], required: true },
    capturedAt: { type: Date, required: true },
    accuracy: { type: Number, default: null },
    alerted: { type: Boolean, default: false },
    eventKey: { type: String, required: true, unique: true },
    createdAt: { type: Date, default: Date.now },
  },
  { versionKey: false }
);

geofenceEventSchema.index({ userId: 1, capturedAt: -1 });
geofenceEventSchema.index({ geofenceId: 1, capturedAt: -1 });
geofenceEventSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 });

const GeofenceEvent = mongoose.model('GeofenceEvent', geofenceEventSchema);
module.exports = { GeofenceEvent };
