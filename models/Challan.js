const mongoose = require('mongoose');

const CHALLAN_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  ISSUED: 'ISSUED',
  CANCELLED: 'CANCELLED',
});

const CHALLAN_STATUS_VALUES = Object.freeze(Object.values(CHALLAN_STATUS));

const CHALLAN_TRANSACTION_TYPES = Object.freeze([
  'SALE_DELIVERY',
  'INSTALLATION',
  'SERVICE',
  'RETURNABLE',
  'OTHER',
]);

const CHALLAN_UNITS = Object.freeze(['NOS', 'PCS', 'SET', 'METER', 'KG', 'OTHER']);

const CHALLAN_FILE_TYPES = Object.freeze(['SIGNED_COPY', 'SUPPORTING']);

const challanItemSchema = new mongoose.Schema({
  itemName: { type: String, required: true, trim: true, maxlength: 200 },
  description: { type: String, trim: true, maxlength: 500, default: '' },
  productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
  quantity: { type: Number, required: true, min: 0.001 },
  unit: { type: String, enum: CHALLAN_UNITS, required: true, default: 'NOS' },
  serialNumbers: { type: [String], default: [] },
  remarks: { type: String, trim: true, maxlength: 500, default: '' },
});

const challanFileSchema = new mongoose.Schema({
  type: { type: String, enum: CHALLAN_FILE_TYPES, required: true, default: 'SIGNED_COPY' },
  storageKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  originalName: { type: String, trim: true, maxlength: 255, default: '' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
});

const challanHistorySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { _id: false }
);

const dispatchLedgerItemSchema = new mongoose.Schema(
  {
    challanItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    quantity: { type: Number, required: true, min: 0.001 },
    serialNumbers: { type: [String], default: [] },
  },
  { _id: false }
);

const dispatchLedgerEntrySchema = new mongoose.Schema(
  {
    dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch', required: true },
    items: { type: [dispatchLedgerItemSchema], default: [] },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const reconLedgerLineSchema = new mongoose.Schema(
  {
    officeItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    used: { type: Number, default: 0 },
    returned: { type: Number, default: 0 },
    damaged: { type: Number, default: 0 },
    missing: { type: Number, default: 0 },
    serialsUsed: { type: [String], default: [] },
    serialsReturned: { type: [String], default: [] },
  },
  { _id: false }
);

const reconLedgerAdditionalSchema = new mongoose.Schema(
  {
    lineId: { type: mongoose.Schema.Types.ObjectId, required: true },
    itemName: { type: String, required: true },
    unit: { type: String, default: 'NOS' },
    quantityTaken: { type: Number, required: true },
    used: { type: Number, default: 0 },
    returned: { type: Number, default: 0 },
    decision: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
  },
  { _id: false }
);

const reconLedgerEntrySchema = new mongoose.Schema(
  {
    engineerChallanId: { type: mongoose.Schema.Types.ObjectId, ref: 'EngineerChallan', required: true },
    lines: { type: [reconLedgerLineSchema], default: [] },
    additional: { type: [reconLedgerAdditionalSchema], default: [] },
    state: { type: String, enum: ['SUBMITTED', 'APPROVED'], default: 'SUBMITTED' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const challanSchema = new mongoose.Schema(
  {
    challanNo: { type: String, trim: true, default: null },
    financialYear: { type: String, required: true, trim: true },
    challanKind: { type: String, enum: ['OFFICE', 'ENGINEER'], default: 'OFFICE' },
    transactionType: { type: String, enum: CHALLAN_TRANSACTION_TYPES, required: true },
    challanDate: { type: Date, required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    customerSnapshot: {
      customerCode: { type: String, default: '' },
      name: { type: String, default: '' },
      companyName: { type: String, default: '' },
      mobile: { type: String, default: '' },
      gstNumber: { type: String, default: '' },
    },
    deliveryAddress: {
      addressText: { type: String, trim: true, maxlength: 500, default: '' },
      city: { type: String, trim: true, maxlength: 100, default: '' },
      state: { type: String, trim: true, maxlength: 100, default: '' },
      pincode: { type: String, trim: true, maxlength: 10, default: '' },
      contactName: { type: String, trim: true, maxlength: 100, default: '' },
      contactMobile: { type: String, trim: true, maxlength: 20, default: '' },
    },
    links: {
      saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
      complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
      assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
      repairId: { type: mongoose.Schema.Types.ObjectId, ref: 'Repair', default: null },
    },
    referenceNo: { type: String, trim: true, maxlength: 100, default: '' },
    items: {
      type: [challanItemSchema],
      validate: {
        validator: (arr) => Array.isArray(arr) && arr.length >= 1 && arr.length <= 100,
        message: 'Challan must have between 1 and 100 items',
      },
    },
    remarks: { type: String, trim: true, maxlength: 2000, default: '' },
    status: { type: String, enum: CHALLAN_STATUS_VALUES, default: CHALLAN_STATUS.DRAFT },
    releasedToCustomer: { type: Boolean, default: false },
    files: { type: [challanFileSchema], default: [] },
    issuedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    issuedAt: { type: Date, default: null },
    cancelledBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    cancelledAt: { type: Date, default: null },
    cancelReason: { type: String, trim: true, maxlength: 1000, default: '' },
    replacesChallanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', default: null },
    replacedByChallanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', default: null },
    history: { type: [challanHistorySchema], default: [] },
    dispatchLedger: { type: [dispatchLedgerEntrySchema], default: [] },
    dispatchVersion: { type: Number, default: 0 },
    materialHolderId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    chargeable: { type: Boolean, default: false },
    reconciliation: {
      ledger: { type: [reconLedgerEntrySchema], default: [] },
      version: { type: Number, default: 0 },
      closedWithBalance: {
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: null },
        reason: { type: String, trim: true, maxlength: 500, default: '' },
      },
    },
    amount: {
      valuePaise: { type: Number, default: null },
      addedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      addedAt: { type: Date, default: null },
      note: { type: String, trim: true, maxlength: 500, default: '' },
    },
    amountHistory: {
      type: [
        {
          valuePaise: Number,
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          at: Date,
          note: String,
          _id: false,
        },
      ],
      default: [],
    },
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
            type: f.type,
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

challanSchema.index(
  { challanNo: 1 },
  { unique: true, partialFilterExpression: { challanNo: { $type: 'string' } } }
);
challanSchema.index({ customerId: 1, challanDate: -1 });
challanSchema.index({ status: 1, challanDate: -1 });
challanSchema.index({ 'links.saleId': 1 });
challanSchema.index({ 'links.complaintId': 1 });
challanSchema.index({ 'links.assetId': 1 });
challanSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const Challan = mongoose.model('Challan', challanSchema);

module.exports = {
  Challan,
  CHALLAN_STATUS,
  CHALLAN_STATUS_VALUES,
  CHALLAN_TRANSACTION_TYPES,
  CHALLAN_UNITS,
  CHALLAN_FILE_TYPES,
};
