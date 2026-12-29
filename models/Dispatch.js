const mongoose = require('mongoose');

const DISPATCH_STATUS = Object.freeze({
  PLANNED: 'PLANNED',
  DISPATCHED: 'DISPATCHED',
  DELIVERED: 'DELIVERED',
  RETURNED: 'RETURNED',
  CANCELLED: 'CANCELLED',
});

const DISPATCH_STATUS_VALUES = Object.freeze(Object.values(DISPATCH_STATUS));

const DISPATCH_MODES = Object.freeze([
  'COURIER',
  'TRANSPORT',
  'OWN_VEHICLE',
  'HAND_DELIVERY',
  'ENGINEER',
]);

const dispatchItemSchema = new mongoose.Schema(
  {
    challanItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    itemName: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    quantity: { type: Number, required: true, min: 0.001 },
    serialNumbers: { type: [String], default: [] },
  },
  { _id: false }
);

const dispatchFileSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  originalName: { type: String, trim: true, maxlength: 255, default: '' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
});

const dispatchHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { _id: false }
);

const dispatchSchema = new mongoose.Schema(
  {
    dispatchNo: { type: String, required: true, unique: true, trim: true },
    challanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', required: true, immutable: true },
    challanNo: { type: String, trim: true, default: '' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    deliveryAddress: {
      addressText: { type: String, trim: true, maxlength: 500, default: '' },
      city: { type: String, trim: true, maxlength: 100, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
      pincode: { type: String, trim: true, maxlength: 10, default: '' },
      contactName: { type: String, trim: true, maxlength: 100, default: '' },
      contactMobile: { type: String, trim: true, maxlength: 20, default: '' },
    },
    items: {
      type: [dispatchItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1,
        message: 'Dispatch must have at least 1 item',
      },
    },
    mode: { type: String, enum: DISPATCH_MODES, required: true },
    courierName: { type: String, trim: true, maxlength: 120, default: '' },
    trackingNo: { type: String, trim: true, maxlength: 120, default: '' },
    vehicleNo: { type: String, trim: true, maxlength: 40, default: '' },
    driverName: { type: String, trim: true, maxlength: 100, default: '' },
    driverMobile: { type: String, trim: true, maxlength: 20, default: '' },
    deliveryPersonId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    plannedDate: { type: Date, default: null },
    dispatchedAt: { type: Date, default: null },
    expectedDeliveryDate: { type: Date, default: null },
    deliveredAt: { type: Date, default: null },
    returnedAt: { type: Date, default: null },
    receivedByName: { type: String, trim: true, maxlength: 100, default: '' },
    receivedByMobile: { type: String, trim: true, maxlength: 20, default: '' },
    status: { type: String, enum: DISPATCH_STATUS_VALUES, default: DISPATCH_STATUS.PLANNED },
    cancelReason: { type: String, trim: true, maxlength: 500, default: '' },
    returnReason: { type: String, trim: true, maxlength: 500, default: '' },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    files: { type: [dispatchFileSchema], default: [] },
    history: { type: [dispatchHistorySchema], default: [] },
    idempotencyKey: { type: String, trim: true, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        if (Array.isArray(ret.files)) {
          ret.files = ret.files.map((f) => ({
            id: f._id ? f._id.toString() : f.id,
            mimeType: f.mimeType,
            sizeBytes: f.sizeBytes,
            originalName: f.originalName,
            uploadedAt: f.uploadedAt,
          }));
        }
        return ret;
      },
    },
  }
);

dispatchSchema.index({ challanId: 1 });
dispatchSchema.index({ customerId: 1, createdAt: -1 });
dispatchSchema.index({ status: 1, dispatchedAt: -1 });
dispatchSchema.index({ trackingNo: 1 });
dispatchSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const Dispatch = mongoose.model('Dispatch', dispatchSchema);

module.exports = {
  Dispatch,
  DISPATCH_STATUS,
  DISPATCH_STATUS_VALUES,
  DISPATCH_MODES,
};
