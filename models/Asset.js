const mongoose = require('mongoose');
const { locationSnapshotSchema } = require('./schemas/locationSnapshot.schema');

const ASSET_STATUS = Object.freeze({
  ACTIVE: 'ACTIVE',
  UNDER_REPAIR: 'UNDER_REPAIR',
  INACTIVE: 'INACTIVE',
  REPLACED: 'REPLACED',
  REMOVED: 'REMOVED',
});

const ASSET_STATUS_VALUES = Object.freeze(Object.values(ASSET_STATUS));

const assetFileSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  originalName: { type: String, trim: true, maxlength: 255, default: '' },
  visibleToCustomer: { type: Boolean, default: false },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
});

const assetSchema = new mongoose.Schema(
  {
    assetNo: {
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
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 150,
    },
    categoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AssetCategory',
      required: true,
    },
    type: { type: String, trim: true, maxlength: 80, default: '' },
    brand: { type: String, trim: true, maxlength: 80, default: '' },
    model: { type: String, trim: true, maxlength: 80, default: '' },
    serialNumber: {
      type: String,
      trim: true,
      uppercase: true,
      maxlength: 100,
      default: null,
    },
    referenceNumber: { type: String, trim: true, maxlength: 100, default: '' },
    site: {
      savedLocationId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'CustomerLocation',
        default: null,
      },
      snapshot: {
        type: locationSnapshotSchema,
        default: null,
      },
      placement: { type: String, trim: true, maxlength: 200, default: '' },
    },
    installation: {
      installedOn: { type: Date, default: null },
      installedBy: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
      workTicketId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
      notes: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    warrantyEndDate: { type: Date, default: null },
    status: {
      type: String,
      enum: ASSET_STATUS_VALUES,
      default: ASSET_STATUS.ACTIVE,
    },
    replacedByAssetId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Asset',
      default: null,
    },
    files: {
      type: [assetFileSchema],
      default: [],
    },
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
            visibleToCustomer: Boolean(f.visibleToCustomer),
            uploadedAt: f.uploadedAt,
          }));
        }
        return ret;
      },
    },
  }
);

assetSchema.index({ customerId: 1, status: 1 });
assetSchema.index({ categoryId: 1 });
assetSchema.index(
  { serialNumber: 1 },
  {
    unique: true,
    partialFilterExpression: { serialNumber: { $type: 'string' } },
  }
);

const Asset = mongoose.model('Asset', assetSchema);

module.exports = {
  Asset,
  ASSET_STATUS,
  ASSET_STATUS_VALUES,
};
