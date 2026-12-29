const mongoose = require('mongoose');

const LOCATION_TYPES = Object.freeze({
  CURRENT: 'CURRENT',
  MANUAL: 'MANUAL',
  PREVIOUS: 'PREVIOUS',
});

const locationSnapshotSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: Object.values(LOCATION_TYPES),
      required: true,
    },
    latitude: { type: Number, min: -90, max: 90, default: null },
    longitude: { type: Number, min: -180, max: 180, default: null },
    accuracy: { type: Number, min: 0, default: null },
    addressText: { type: String, trim: true, maxlength: 500, default: '' },
    landmark: { type: String, trim: true, maxlength: 200, default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    pincode: { type: String, trim: true, maxlength: 6, default: '' },
    savedLocationId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'CustomerLocation',
      default: null,
    },
  },
  { _id: false }
);

module.exports = {
  locationSnapshotSchema,
  LOCATION_TYPES,
};
