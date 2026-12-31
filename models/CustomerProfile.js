const mongoose = require('mongoose');

const CUSTOMER_TYPES = Object.freeze({
  NEW: 'NEW',
  REGISTERED: 'REGISTERED',
});

const CUSTOMER_TYPE_VALUES = Object.freeze(Object.values(CUSTOMER_TYPES));

const CUSTOMER_SOURCES = Object.freeze({
  SALES: 'SALES',
  SELF: 'SELF',
  ADMIN: 'ADMIN',
});

const CUSTOMER_SOURCE_VALUES = Object.freeze(Object.values(CUSTOMER_SOURCES));

const addressSchema = new mongoose.Schema(
  {
    line1: { type: String, trim: true, maxlength: 150, default: '' },
    line2: { type: String, trim: true, maxlength: 150, default: '' },
    area: { type: String, trim: true, maxlength: 100, default: '' },
    city: { type: String, trim: true, maxlength: 100, default: '' },
    state: { type: String, trim: true, maxlength: 100, default: '' },
    pincode: { type: String, trim: true, maxlength: 6, default: '' },
  },
  { _id: false }
);

const customerProfileSchema = new mongoose.Schema(
  {
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      unique: true,
    },
    companyName: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
    },
    contactPerson: {
      type: String,
      trim: true,
      maxlength: 100,
      default: '',
    },
    alternateMobile: {
      type: String,
      trim: true,
      default: null,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    address: {
      type: addressSchema,
      default: () => ({}),
    },
    addresses: {
      type: [addressSchema],
      default: [],
    },
    gstNumber: {
      type: String,
      trim: true,
      uppercase: true,
      default: null,
    },
    profilePhoto: {
      type: String,
      trim: true,
      default: null,
    },
    customerType: {
      type: String,
      enum: [...CUSTOMER_TYPE_VALUES, null],
      default: null,
    },
    customerTypeSetBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    customerTypeSetAt: {
      type: Date,
      default: null,
    },
    source: {
      type: String,
      enum: CUSTOMER_SOURCE_VALUES,
      required: true,
      immutable: true,
    },
    notes: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: '',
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

customerProfileSchema.index({ createdBy: 1, createdAt: -1 });
customerProfileSchema.index({ customerType: 1 });
customerProfileSchema.index({ 'address.city': 1 });

const CustomerProfile = mongoose.model('CustomerProfile', customerProfileSchema);

module.exports = {
  CustomerProfile,
  CUSTOMER_TYPES,
  CUSTOMER_TYPE_VALUES,
  CUSTOMER_SOURCES,
  CUSTOMER_SOURCE_VALUES,
};
