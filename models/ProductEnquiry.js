const mongoose = require('mongoose');

const ENQUIRY_STATUS = Object.freeze({
  NEW: 'NEW',
  CONTACTED: 'CONTACTED',
  CONVERTED: 'CONVERTED',
  CLOSED: 'CLOSED',
});

const ENQUIRY_STATUS_VALUES = Object.freeze(Object.values(ENQUIRY_STATUS));

const ENQUIRY_SOURCE = Object.freeze({
  WEBSITE: 'WEBSITE',
  APP: 'APP',
});

const ENQUIRY_SOURCE_VALUES = Object.freeze(Object.values(ENQUIRY_SOURCE));

const ENQUIRY_STATUS_TRANSITIONS = Object.freeze({
  [ENQUIRY_STATUS.NEW]: [ENQUIRY_STATUS.CONTACTED, ENQUIRY_STATUS.CLOSED],
  [ENQUIRY_STATUS.CONTACTED]: [ENQUIRY_STATUS.CONVERTED, ENQUIRY_STATUS.CLOSED],
  [ENQUIRY_STATUS.CONVERTED]: [],
  [ENQUIRY_STATUS.CLOSED]: [],
});

const historyItemSchema = new mongoose.Schema(
  {
    status: { type: String, enum: ENQUIRY_STATUS_VALUES, required: true },
    assignedTo: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const productEnquirySchema = new mongoose.Schema(
  {
    enquiryNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    productNameSnapshot: {
      type: String,
      trim: true,
      default: null,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 100,
    },
    mobile: {
      type: String,
      required: true,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
      default: null,
    },
    city: {
      type: String,
      trim: true,
      maxlength: 100,
      default: null,
    },
    message: {
      type: String,
      trim: true,
      maxlength: 2000,
      default: null,
    },
    quantity: {
      type: Number,
      min: 1,
      max: 1000,
      default: 1,
    },
    customerUserId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    source: {
      type: String,
      enum: ENQUIRY_SOURCE_VALUES,
      default: ENQUIRY_SOURCE.WEBSITE,
    },
    status: {
      type: String,
      enum: ENQUIRY_STATUS_VALUES,
      default: ENQUIRY_STATUS.NEW,
    },
    assignedTo: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    history: {
      type: [historyItemSchema],
      default: [],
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

productEnquirySchema.index({ status: 1, createdAt: -1 });
productEnquirySchema.index({ assignedTo: 1, status: 1 });
productEnquirySchema.index({ mobile: 1 });

const ProductEnquiry = mongoose.model('ProductEnquiry', productEnquirySchema);

module.exports = {
  ProductEnquiry,
  ENQUIRY_STATUS,
  ENQUIRY_STATUS_VALUES,
  ENQUIRY_SOURCE,
  ENQUIRY_SOURCE_VALUES,
  ENQUIRY_STATUS_TRANSITIONS,
};
