const mongoose = require('mongoose');

const ENGINEER_CHALLAN_STATUS = Object.freeze({
  DRAFT: 'DRAFT',
  SUBMITTED: 'SUBMITTED',
  APPROVED: 'APPROVED',
  REJECTED: 'REJECTED',
});

const ENGINEER_CHALLAN_STATUS_VALUES = Object.freeze(Object.values(ENGINEER_CHALLAN_STATUS));

const ecLineSchema = new mongoose.Schema(
  {
    officeItemId: { type: mongoose.Schema.Types.ObjectId, required: true },
    itemName: { type: String, required: true, trim: true },
    unit: { type: String, required: true, trim: true },
    used: { type: Number, default: 0, min: 0 },
    returned: { type: Number, default: 0, min: 0 },
    damaged: { type: Number, default: 0, min: 0 },
    missing: { type: Number, default: 0, min: 0 },
    serialsUsed: { type: [String], default: [] },
    serialsReturned: { type: [String], default: [] },
    remarks: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false }
);

const ecAdditionalItemSchema = new mongoose.Schema({
  itemName: { type: String, required: true, trim: true, maxlength: 200 },
  unit: { type: String, required: true, trim: true, default: 'NOS' },
  quantityTaken: { type: Number, required: true, min: 0.001 },
  used: { type: Number, default: 0, min: 0 },
  returned: { type: Number, default: 0, min: 0 },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  source: { type: String, enum: ['EXTRA_ISSUE', 'PURCHASED', 'OTHER'], default: 'OTHER' },
  decision: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default: 'PENDING' },
});

const ecFileSchema = new mongoose.Schema({
  storageKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  originalName: { type: String, trim: true, maxlength: 255, default: '' },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
});

const ecVersionSchema = new mongoose.Schema(
  {
    version: { type: Number, required: true },
    lines: { type: mongoose.Schema.Types.Mixed, default: [] },
    additionalItems: { type: mongoose.Schema.Types.Mixed, default: [] },
    status: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
  },
  { _id: false }
);

const engineerChallanSchema = new mongoose.Schema(
  {
    engineerChallanNo: { type: String, trim: true, default: null },
    officeChallanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', required: true, immutable: true },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    visitDate: { type: Date, required: true },
    lines: { type: [ecLineSchema], default: [] },
    additionalItems: { type: [ecAdditionalItemSchema], default: [] },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    files: { type: [ecFileSchema], default: [] },
    status: { type: String, enum: ENGINEER_CHALLAN_STATUS_VALUES, default: ENGINEER_CHALLAN_STATUS.DRAFT },
    reviewRemarks: { type: String, trim: true, maxlength: 1000, default: '' },
    reviewedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reviewedAt: { type: Date, default: null },
    versions: { type: [ecVersionSchema], default: [] },
    idempotencyKey: { type: String, trim: true, default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  }
);

engineerChallanSchema.index(
  { engineerChallanNo: 1 },
  { unique: true, partialFilterExpression: { engineerChallanNo: { $type: 'string' } } }
);
engineerChallanSchema.index({ officeChallanId: 1 });
engineerChallanSchema.index({ engineerId: 1, createdAt: -1 });
engineerChallanSchema.index({ complaintId: 1 });
engineerChallanSchema.index({ status: 1 });
engineerChallanSchema.index(
  { engineerId: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const EngineerChallan = mongoose.model('EngineerChallan', engineerChallanSchema);

module.exports = {
  EngineerChallan,
  ENGINEER_CHALLAN_STATUS,
  ENGINEER_CHALLAN_STATUS_VALUES,
};
