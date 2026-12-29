const mongoose = require('mongoose');

const LOCATION_SOURCES = Object.freeze({
  CURRENT: 'CURRENT',
  MANUAL: 'MANUAL',
});

const geoPointSchema = new mongoose.Schema(
  {
    type: {
      type: String,
      enum: ['Point'],
      required: true,
    },
    coordinates: {
      type: [Number], // [longitude, latitude]
      required: true,
      validate: {
        validator: (coords) =>
          Array.isArray(coords) &&
          coords.length === 2 &&
          coords[0] >= -180 &&
          coords[0] <= 180 &&
          coords[1] >= -90 &&
          coords[1] <= 90,
        message: 'GeoJSON coordinates must be [longitude, latitude]',
      },
    },
  },
  { _id: false }
);

const customerLocationSchema = new mongoose.Schema(
  {
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    label: {
      type: String,
      trim: true,
      maxlength: 40,
      default: '',
    },
    addressText: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    landmark: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
    },
    area: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    state: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    pincode: {
      type: String,
      trim: true,
      maxlength: 6,
      default: '',
    },
    geo: {
      type: geoPointSchema,
      default: undefined, // omitted completely when unknown
    },
    accuracy: {
      type: Number,
      min: 0,
      default: null,
    },
    source: {
      type: String,
      enum: Object.values(LOCATION_SOURCES),
      required: true,
    },
    isDefault: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastUsedAt: {
      type: Date,
      default: Date.now,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

customerLocationSchema.index({ customerId: 1, isActive: 1, lastUsedAt: -1 });
customerLocationSchema.index({ geo: '2dsphere' }, { sparse: true });
customerLocationSchema.index(
  { customerId: 1 },
  {
    unique: true,
    partialFilterExpression: { isDefault: true, isActive: true },
  }
);

const CustomerLocation = mongoose.model('CustomerLocation', customerLocationSchema);

module.exports = {
  CustomerLocation,
  LOCATION_SOURCES,
};
