const mongoose = require('mongoose');

const APPROVAL_STATUSES = Object.freeze([
  'PENDING',
  'APPROVED',
  'EXECUTING',
  'EXECUTED',
  'FAILED',
  'REJECTED',
  'CANCELLED',
  'EXPIRED',
]);

const APPROVAL_ACTIONS = Object.freeze(['DEACTIVATE', 'ARCHIVE', 'DELETE']);

const approvalRequestSchema = new mongoose.Schema(
  {
    number: { type: String, required: true, unique: true, trim: true },
    targetType: { type: String, required: true, trim: true, uppercase: true },
    targetId: { type: mongoose.Schema.Types.ObjectId, required: true },
    targetSnapshot: {
      label: { type: String, default: '' },
      reference: { type: String, default: '' },
    },
    action: { type: String, enum: APPROVAL_ACTIONS, required: true },
    reason: { type: String, required: true, trim: true, minlength: 10, maxlength: 1000 },
    referenceNote: { type: String, trim: true, maxlength: 500, default: '' },
    status: { type: String, enum: APPROVAL_STATUSES, default: 'PENDING' },
    openKey: { type: String, default: undefined }, // targetType:targetId while open
    requestedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    remarks: { type: String, trim: true, maxlength: 1000, default: '' },
    executedAt: { type: Date, default: null },
    failureReason: { type: String, default: null },
    expiresAt: { type: Date, default: null },
    history: [
      {
        status: { type: String, enum: APPROVAL_STATUSES, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

approvalRequestSchema.index({ openKey: 1 }, { unique: true, sparse: true });
approvalRequestSchema.index({ requestedBy: 1, createdAt: -1 });
approvalRequestSchema.index({ status: 1, expiresAt: 1 });

const ApprovalRequest = mongoose.model('ApprovalRequest', approvalRequestSchema);
module.exports = { ApprovalRequest, APPROVAL_STATUSES, APPROVAL_ACTIONS };
