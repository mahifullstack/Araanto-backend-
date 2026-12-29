const mongoose = require('mongoose');
const {
  locationSnapshotSchema,
  LOCATION_TYPES,
} = require('./schemas/locationSnapshot.schema');

const COMPLAINT_STATUS = Object.freeze({
  NEW: 'NEW',
  UNDER_REVIEW: 'UNDER_REVIEW',
  ASSIGNED: 'ASSIGNED',
  IN_PROGRESS: 'IN_PROGRESS',
  COMPLETED: 'COMPLETED',
  CLOSED: 'CLOSED',
  CANCELLED: 'CANCELLED',
});

const COMPLAINT_STATUS_VALUES = Object.freeze(Object.values(COMPLAINT_STATUS));

const COMPLAINT_PRIORITY = Object.freeze({
  NORMAL: 'NORMAL',
  HIGH: 'HIGH',
  URGENT: 'URGENT',
});

const COMPLAINT_PRIORITY_VALUES = Object.freeze(Object.values(COMPLAINT_PRIORITY));

const PRIORITY_RANK = Object.freeze({
  [COMPLAINT_PRIORITY.NORMAL]: 1,
  [COMPLAINT_PRIORITY.HIGH]: 2,
  [COMPLAINT_PRIORITY.URGENT]: 3,
});

const ATTACHMENT_KINDS = Object.freeze({
  PHOTO: 'PHOTO',
  AUDIO: 'AUDIO',
  VIDEO: 'VIDEO',
});

const attachmentSchema = new mongoose.Schema({
  kind: {
    type: String,
    enum: Object.values(ATTACHMENT_KINDS),
    required: true,
  },
  storageKey: {
    type: String,
    required: true,
    trim: true,
  },
  mimeType: {
    type: String,
    required: true,
    trim: true,
  },
  sizeBytes: {
    type: Number,
    required: true,
    min: 1,
  },
  originalName: {
    type: String,
    trim: true,
    maxlength: 255,
    default: '',
  },
  uploadedBy: {
    type: mongoose.Schema.Types.ObjectId,
    ref: 'User',
    required: true,
  },
  uploadedAt: {
    type: Date,
    default: Date.now,
  },
});

const assignedEngineerSchema = new mongoose.Schema(
  {
    engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    isLead: { type: Boolean, default: false },
    assignedAt: { type: Date, default: Date.now },
    assignedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    seenAt: { type: Date, default: null },
  },
  { _id: false }
);

const assignmentHistorySchema = new mongoose.Schema(
  {
    action: {
      type: String,
      enum: ['ASSIGNED', 'CHANGED', 'RESCHEDULED', 'UNASSIGNED'],
      required: true,
    },
    added: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    removed: { type: [mongoose.Schema.Types.ObjectId], default: [] },
    leadId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    scheduledStart: { type: Date, default: null },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const serviceUpdateSchema = new mongoose.Schema({
  note: { type: String, required: true, trim: true, maxlength: 1000 },
  by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  at: { type: Date, default: Date.now },
});

const reassignmentRequestSchema = new mongoose.Schema({
  engineerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  reason: { type: String, required: true, trim: true, maxlength: 500 },
  status: {
    type: String,
    enum: ['PENDING', 'APPROVED', 'REJECTED'],
    default: 'PENDING',
  },
  decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  decidedAt: { type: Date, default: null },
  decisionNote: { type: String, trim: true, maxlength: 500, default: '' },
  createdAt: { type: Date, default: Date.now },
});

const closureHistorySchema = new mongoose.Schema(
  {
    cycle: { type: Number, required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    closedByRole: { type: String, default: null },
    closedAt: { type: Date, default: null },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    resolvedAt: { type: Date, default: null },
    resolutionMs: { type: Number, default: null },
    completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    workSummary: { type: String, trim: true, maxlength: 3000, default: '' },
    reopenedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    reopenedAt: { type: Date, default: null },
    reopenReason: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { _id: false }
);

const complaintSchema = new mongoose.Schema(
  {
    complaintNo: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },
    customerId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
      immutable: true,
    },
    taskType: {
      type: String,
      enum: ['COMPLAINT', 'WORK'],
      default: 'COMPLAINT',
    },
    serviceCategoryId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'ServiceCategory',
      default: null,
    },
    title: {
      type: String,
      trim: true,
      maxlength: 150,
      default: '',
    },
    description: {
      type: String,
      trim: true,
      maxlength: 3000,
      default: '',
    },
    location: {
      type: locationSnapshotSchema,
      required: true,
    },
    attachments: {
      type: [attachmentSchema],
      default: [],
    },
    status: {
      type: String,
      enum: COMPLAINT_STATUS_VALUES,
      default: COMPLAINT_STATUS.NEW,
    },
    priority: {
      type: String,
      enum: COMPLAINT_PRIORITY_VALUES,
      default: COMPLAINT_PRIORITY.NORMAL,
    },
    priorityRank: {
      type: Number,
      enum: [1, 2, 3],
      default: 1,
    },
    priorityReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    priorityChangedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      default: null,
    },
    priorityChangedAt: {
      type: Date,
      default: null,
    },
    idempotencyKey: {
      type: String,
      trim: true,
      default: null,
    },
    cancelledAt: {
      type: Date,
      default: null,
    },
    cancelReason: {
      type: String,
      trim: true,
      maxlength: 1000,
      default: null,
    },
    assignment: {
      engineers: { type: [assignedEngineerSchema], default: [] },
      scheduledStart: { type: Date, default: null },
      durationMinutes: { type: Number, default: 60 },
      optionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AssignmentOption', default: null },
      instructions: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    assignmentVersion: {
      type: Number,
      default: 0,
    },
    assignmentHistory: {
      type: [assignmentHistorySchema],
      default: [],
    },
    service: {
      startedAt: { type: Date, default: null },
      startedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      completedAt: { type: Date, default: null },
      completedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      workSummary: { type: String, trim: true, maxlength: 3000, default: '' },
      actualMinutes: { type: Number, default: null },
      updates: { type: [serviceUpdateSchema], default: [] },
    },
    reassignmentRequests: {
      type: [reassignmentRequestSchema],
      default: [],
    },
    times: {
      firstAssignedAt: { type: Date, default: null },
      lastAssignedAt: { type: Date, default: null },
      acceptedAt: { type: Date, default: null },
      visitedAt: { type: Date, default: null },
      startedAt: { type: Date, default: null },
      resolvedAt: { type: Date, default: null },
      closedAt: { type: Date, default: null },
      cancelledAt: { type: Date, default: null },
      resolutionMs: { type: Number, default: null },
    },
    assetId: {
      type: mongoose.Schema.Types.ObjectId,
      default: null,
    },
    adminClosureRequired: {
      type: Boolean,
      default: false,
    },
    cycle: {
      type: Number,
      default: 1,
      min: 1,
    },
    closure: {
      closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      closedByRole: { type: String, default: null },
      closedAt: { type: Date, default: null },
      remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    },
    closureHistory: {
      type: [closureHistorySchema],
      default: [],
    },
    review: {
      linkSharedAt: { type: Date, default: null },
      linkSharedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
      shareCount: { type: Number, default: 0 },
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        if (Array.isArray(ret.attachments)) {
          ret.attachments = ret.attachments.map((att) => ({
            id: att._id ? att._id.toString() : att.id,
            kind: att.kind,
            mimeType: att.mimeType,
            sizeBytes: att.sizeBytes,
            originalName: att.originalName,
            uploadedAt: att.uploadedAt,
          }));
        }
        return ret;
      },
    },
  }
);

complaintSchema.index({ customerId: 1, createdAt: -1 });
complaintSchema.index({ status: 1, priorityRank: -1, createdAt: 1 });
complaintSchema.index({ status: 1, createdAt: 1 });
complaintSchema.index({ 'times.resolvedAt': 1 });
complaintSchema.index({ 'assignment.engineers.engineerId': 1, status: 1 });
complaintSchema.index({ 'assignment.scheduledStart': 1 });
complaintSchema.index(
  { customerId: 1, idempotencyKey: 1 },
  {
    unique: true,
    partialFilterExpression: { idempotencyKey: { $type: 'string' } },
  }
);

const Complaint = mongoose.model('Complaint', complaintSchema);

module.exports = {
  Complaint,
  COMPLAINT_STATUS,
  COMPLAINT_STATUS_VALUES,
  COMPLAINT_PRIORITY,
  COMPLAINT_PRIORITY_VALUES,
  PRIORITY_RANK,
  LOCATION_TYPES,
  ATTACHMENT_KINDS,
};
