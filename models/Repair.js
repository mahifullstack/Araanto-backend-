const mongoose = require('mongoose');

const REPAIR_STATUS = Object.freeze({
  NEW: 'NEW',
  ASSIGNED: 'ASSIGNED',
  RECEIVED: 'RECEIVED',
  UNDER_INSPECTION: 'UNDER_INSPECTION',
  IN_PROGRESS: 'IN_PROGRESS',
  WAITING: 'WAITING',
  COMPLETED: 'COMPLETED',
  DELIVERED: 'DELIVERED',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
});

const REPAIR_STATUS_VALUES = Object.freeze(Object.values(REPAIR_STATUS));
const REPAIR_SOURCES = Object.freeze(['CUSTOMER_REQUEST', 'ADMIN', 'INTERNAL']);
const REPAIR_PRIORITIES = Object.freeze(['NORMAL', 'HIGH', 'URGENT']);
const CURRENT_LOC_TYPES = Object.freeze(['CUSTOMER_SITE', 'OFFICE', 'GODOWN', 'WORKSHOP', 'OTHER']);
const MATERIAL_TYPES = Object.freeze(['USED', 'RETURNED']);
const PHOTO_STAGES = Object.freeze(['BEFORE', 'AFTER']);

const movementSchema = new mongoose.Schema(
  {
    from: { type: mongoose.Schema.Types.Mixed, default: null },
    to: { type: mongoose.Schema.Types.Mixed, required: true },
    fromCustodianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    toCustodianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const progressSchema = new mongoose.Schema({
  note: { type: String, required: true, trim: true, maxlength: 1000 },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  at: { type: Date, default: Date.now },
});

const materialSchema = new mongoose.Schema({
  type: { type: String, enum: MATERIAL_TYPES, required: true },
  itemName: { type: String, required: true, trim: true, maxlength: 150 },
  quantity: { type: Number, required: true, min: 0.001 },
  unit: { type: String, trim: true, maxlength: 20, default: 'NOS' },
  remarks: { type: String, trim: true, maxlength: 500, default: '' },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  at: { type: Date, default: Date.now },
  isVoid: { type: Boolean, default: false },
  voidReason: { type: String, trim: true, maxlength: 500, default: '' },
});

const statusHistorySchema = new mongoose.Schema(
  {
    from: { type: String, default: null },
    to: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    note: { type: String, trim: true, maxlength: 1000, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const photoSchema = new mongoose.Schema({
  stage: { type: String, enum: PHOTO_STAGES, default: 'BEFORE' },
  storageKey: { type: String, required: true, trim: true },
  mimeType: { type: String, required: true, trim: true },
  sizeBytes: { type: Number, required: true, min: 1 },
  uploadedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  uploadedAt: { type: Date, default: Date.now },
});

const repairSchema = new mongoose.Schema(
  {
    repairNo: { type: String, required: true, unique: true, trim: true },
    source: { type: String, enum: REPAIR_SOURCES, required: true, default: 'ADMIN' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
    itemName: { type: String, required: true, trim: true, minlength: 2, maxlength: 150 },
    serialNumber: { type: String, trim: true, maxlength: 100, default: '' },
    problemDescription: { type: String, required: true, trim: true, maxlength: 3000 },
    repairDate: { type: Date, required: true },
    categoryId: { type: mongoose.Schema.Types.ObjectId, ref: 'RepairCategory', required: true },
    subcategoryId: { type: mongoose.Schema.Types.ObjectId, default: null },
    priority: { type: String, enum: REPAIR_PRIORITIES, default: 'NORMAL' },
    responsible: {
      userIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
      leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
    currentLocation: {
      type: { type: String, enum: CURRENT_LOC_TYPES, default: 'CUSTOMER_SITE' },
      locationId: { type: mongoose.Schema.Types.ObjectId, ref: 'RepairLocation', default: null },
      addressText: { type: String, trim: true, maxlength: 500, default: '' },
    },
    currentCustodianId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    movements: { type: [movementSchema], default: [] },
    progress: { type: [progressSchema], default: [] },
    inspectionNotes: { type: String, trim: true, maxlength: 2000, default: '' },
    materials: { type: [materialSchema], default: [] },
    challanIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Challan', default: [] },
    completion: {
      workDone: { type: String, trim: true, maxlength: 3000, default: '' },
      completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      completedAt: { type: Date, default: null },
    },
    deliveredAt: { type: Date, default: null },
    receivedByName: { type: String, trim: true, maxlength: 100, default: '' },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    closedAt: { type: Date, default: null },
    closeRemarks: { type: String, trim: true, maxlength: 1000, default: '' },
    cancelReason: { type: String, trim: true, maxlength: 1000, default: '' },
    status: { type: String, enum: REPAIR_STATUS_VALUES, default: REPAIR_STATUS.NEW },
    statusHistory: { type: [statusHistorySchema], default: [] },
    photos: { type: [photoSchema], default: [] },
    assetMarkedUnderRepair: { type: Boolean, default: false },
    expectedCompletionDate: { type: Date, default: null },
    lastProgressAt: { type: Date, default: null },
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
        if (Array.isArray(ret.photos)) {
          ret.photos = ret.photos.map((p) => ({
            id: p._id ? p._id.toString() : p.id,
            stage: p.stage,
            mimeType: p.mimeType,
            sizeBytes: p.sizeBytes,
            uploadedAt: p.uploadedAt,
          }));
        }
        return ret;
      },
    },
  }
);

repairSchema.index({ status: 1, createdAt: 1 });
repairSchema.index({ 'responsible.userIds': 1 });
repairSchema.index({ customerId: 1 });
repairSchema.index({ categoryId: 1 });
repairSchema.index({ 'currentLocation.locationId': 1 });
repairSchema.index({ assetId: 1 });
repairSchema.index(
  { createdBy: 1, idempotencyKey: 1 },
  { unique: true, partialFilterExpression: { idempotencyKey: { $type: 'string' } } }
);

const Repair = mongoose.model('Repair', repairSchema);

module.exports = {
  Repair,
  REPAIR_STATUS,
  REPAIR_STATUS_VALUES,
  REPAIR_SOURCES,
  REPAIR_PRIORITIES,
  CURRENT_LOC_TYPES,
  MATERIAL_TYPES,
  PHOTO_STAGES,
};
