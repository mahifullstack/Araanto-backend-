const mongoose = require('mongoose');

const SALE_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  RETURNED: 'RETURNED',
  REVIEWED: 'REVIEWED',
  CANCELLED: 'CANCELLED',
});

const SALE_STATUS_VALUES = Object.freeze(Object.values(SALE_STATUS));

const saleItemSchema = new mongoose.Schema(
  {
    productId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Product',
      default: null,
    },
    itemName: {
      type: String,
      required: true,
      trim: true,
      maxlength: 150,
    },
    description: {
      type: String,
      trim: true,
      maxlength: 500,
      default: '',
    },
    quantity: {
      type: Number,
      required: true,
      min: 0.001,
    },
    ratePaise: {
      type: Number,
      required: true,
      min: 0,
    },
    discountPaise: {
      type: Number,
      default: 0,
      min: 0,
    },
    lineTotalPaise: {
      type: Number,
      required: true,
      min: 0,
    },
  },
  { _id: false }
);

const statusHistorySchema = new mongoose.Schema(
  {
    from: { type: String, enum: [...SALE_STATUS_VALUES, null], default: null },
    to: { type: String, enum: SALE_STATUS_VALUES, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const saleSchema = new mongoose.Schema(
  {
    saleNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    salesPersonId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    enquiryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ProductEnquiry',
      default: null,
    },
    saleDate: {
      type: Date,
      required: true,
      default: Date.now,
    },
    items: {
      type: [saleItemSchema],
      required: true,
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 50,
        message: 'A sale must contain between 1 and 50 items',
      },
    },
    subTotalPaise: { type: Number, required: true, min: 0 },
    discountTotalPaise: { type: Number, required: true, min: 0 },
    totalPaise: { type: Number, required: true, min: 0 },
    remarks: { type: String, trim: true, maxlength: 2000, default: '' },
    status: {
      type: String,
      enum: SALE_STATUS_VALUES,
      default: SALE_STATUS.DRAFT,
    },
    submittedAt: { type: Date, default: null },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    returnReason: { type: String, trim: true, maxlength: 1000, default: null },
    cancelReason: { type: String, trim: true, maxlength: 1000, default: null },
    statusHistory: { type: [statusHistorySchema], default: [] },
    idempotencyKey: { type: String, trim: true, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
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

saleSchema.index({ salesPersonId: 1, saleDate: -1 });
saleSchema.index({ customerId: 1, saleDate: -1 });
saleSchema.index({ status: 1, submittedAt: -1 });
saleSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);
saleSchema.index(
  { enquiryId: 1 },
  {
    unique: true,
    partialFilterExpression: {
      enquiryId: { $type: 'objectId' },
      status: { $in: ['DRAFT', 'SUBMITTED', 'RETURNED', 'REVIEWED'] },
    },
  }
);

const Sale = mongoose.model('Sale', saleSchema);

module.exports = {
  Sale,
  SALE_STATUS,
  SALE_STATUS_VALUES,
};
