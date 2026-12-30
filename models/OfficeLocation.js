const mongoose = require('mongoose');

const officeLocationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    address: { type: String, trim: true, default: '', maxlength: 300 },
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
    radiusMeters: { type: Number, required: true, min: 50, max: 2000, default: 150 },
    isActive: { type: Boolean, default: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

officeLocationSchema.index({ geo: '2dsphere' });
officeLocationSchema.index({ isActive: 1, name: 1 });

const OfficeLocation = mongoose.model('OfficeLocation', officeLocationSchema);

module.exports = { OfficeLocation };
