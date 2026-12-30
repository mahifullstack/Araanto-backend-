const mongoose = require('mongoose');

const GEOFENCE_TYPES = Object.freeze(['HOME_BASE', 'CUSTOMER_SITE', 'AREA']);

const geofenceSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    type: { type: String, enum: GEOFENCE_TYPES, required: true },
    geo: {
      type: { type: String, enum: ['Point'], required: true, default: 'Point' },
      coordinates: {
        type: [Number], // [lng, lat]
        required: true,
        validate: {
          validator: (v) => Array.isArray(v) && v.length === 2,
          message: 'geo.coordinates must be [longitude, latitude]',
        },
      },
    },
    radiusMeters: { type: Number, required: true, min: 100, max: 20000 },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null }, // required for HOME_BASE
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    savedLocationId: { type: mongoose.Schema.Types.ObjectId, default: null },
    areaCode: { type: String, trim: true, maxlength: 80, default: '' },
    alertOnEnter: { type: Boolean, default: false },
    alertRecipientIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
    acknowledgedAt: { type: Date, default: null },
    acknowledgedVersion: { type: Number, default: 0 },
    version: { type: Number, default: 1 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    auditLog: [
      {
        action: { type: String, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

geofenceSchema.index({ geo: '2dsphere' });
geofenceSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { type: 'HOME_BASE', isActive: true } }
);
geofenceSchema.index({ type: 1, isActive: 1 });

const Geofence = mongoose.model('Geofence', geofenceSchema);
module.exports = { Geofence, GEOFENCE_TYPES };
