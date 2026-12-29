const mongoose = require('mongoose');

const DOCUMENT_CATEGORIES = Object.freeze(['BILL', 'CHALLAN', 'PRODUCT', 'SERVICE', 'OTHER']);
const DOCUMENT_STATUS = Object.freeze({ ACTIVE: 'ACTIVE', ARCHIVED: 'ARCHIVED' });
const DOCUMENT_STATUS_VALUES = Object.freeze(Object.values(DOCUMENT_STATUS));

const fileInfoSchema = new mongoose.Schema(
  {
    storageKey: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    originalName: { type: String, trim: true, maxlength: 255, default: '' },
    sha256: { type: String, required: true, trim: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const previousFileSchema = new mongoose.Schema(
  {
    storageKey: { type: String, required: true, trim: true },
    mimeType: { type: String, required: true, trim: true },
    sizeBytes: { type: Number, required: true, min: 1 },
    originalName: { type: String, trim: true, maxlength: 255, default: '' },
    sha256: { type: String, required: true, trim: true },
    uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    uploadedAt: { type: Date, required: true },
    replacedAt: { type: Date, default: Date.now },
    replacedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: true }
);

const historySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false }
);

const documentSchema = new mongoose.Schema(
  {
    documentNo: { type: String, required: true, unique: true, trim: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    category: { type: String, enum: DOCUMENT_CATEGORIES, required: true },
    title: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    referenceNo: { type: String, trim: true, maxlength: 100, default: '' },
    documentDate: { type: Date, default: null },
    links: {
      complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
      saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
      challanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', default: null },
      assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
    },
    file: { type: fileInfoSchema, required: true },
    previousFiles: { type: [previousFileSchema], default: [] },
    visibleToCustomer: { type: Boolean, default: false },
    releasedAt: { type: Date, default: null },
    releasedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    firstViewedByCustomerAt: { type: Date, default: null },
    status: { type: String, enum: DOCUMENT_STATUS_VALUES, default: DOCUMENT_STATUS.ACTIVE },
    archivedAt: { type: Date, default: null },
    archivedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    archiveReason: { type: String, trim: true, maxlength: 500, default: '' },
    history: { type: [historySchema], default: [] },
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
        if (ret.file) {
          ret.file = {
            mimeType: ret.file.mimeType,
            sizeBytes: ret.file.sizeBytes,
            originalName: ret.file.originalName,
            sha256: ret.file.sha256,
            uploadedAt: ret.file.uploadedAt,
          };
        }
        if (Array.isArray(ret.previousFiles)) {
          ret.previousFiles = ret.previousFiles.map((p, idx) => ({
            version: idx + 1,
            mimeType: p.mimeType,
            sizeBytes: p.sizeBytes,
            originalName: p.originalName,
            replacedAt: p.replacedAt,
            reason: p.reason,
          }));
        }
        return ret;
      },
    },
  }
);

documentSchema.index({ customerId: 1, status: 1, documentDate: -1 });
documentSchema.index({ category: 1 });
documentSchema.index({ referenceNo: 1 });
documentSchema.index({ customerId: 1, 'file.sha256': 1 });

const Document = mongoose.model('Document', documentSchema);

module.exports = {
  Document,
  DOCUMENT_CATEGORIES,
  DOCUMENT_STATUS,
  DOCUMENT_STATUS_VALUES,
};
