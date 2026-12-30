const mongoose = require('mongoose');

const SESSION_STATES = Object.freeze(['OPEN', 'CLOSED', 'INCOMPLETE', 'REGULARISED']);
const PRESENCE_TYPES = Object.freeze(['IN_OFFICE', 'ON_FIELD', 'UNKNOWN']);
const APPROVAL_STATUSES = Object.freeze(['NOT_REQUIRED', 'PENDING', 'APPROVED', 'REJECTED']);
const SESSION_SOURCES = Object.freeze(['APP', 'REGULARISATION']);

const punchLocationSchema = new mongoose.Schema(
  {
    lat: { type: Number, default: null },
    lng: { type: Number, default: null },
    accuracyMeters: { type: Number, default: null },
    isMocked: { type: Boolean, default: false },
    addressText: { type: String, trim: true, default: '' },
    capturedAt: { type: Date, default: null },
  },
  { _id: false }
);

const approvalSchema = new mongoose.Schema(
  {
    status: { type: String, enum: APPROVAL_STATUSES, default: 'NOT_REQUIRED' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    remarks: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const auditEntrySchema = new mongoose.Schema(
  {
    action: { type: String, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    at: { type: Date, default: Date.now },
    before: { type: mongoose.Schema.Types.Mixed, default: null },
    after: { type: mongoose.Schema.Types.Mixed, default: null },
    note: { type: String, trim: true, default: '' },
  },
  { _id: false }
);

const attendanceSessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    roleSnapshot: { type: String, required: true, trim: true },
    workDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    state: { type: String, enum: SESSION_STATES, default: 'OPEN' },
    source: { type: String, enum: SESSION_SOURCES, default: 'APP' },

    clockInAt: { type: Date, required: true },
    clockInLocation: { type: punchLocationSchema, default: () => ({}) },
    clockInPresence: { type: String, enum: PRESENCE_TYPES, default: 'UNKNOWN' },
    clockInOfficeId: { type: mongoose.Schema.Types.ObjectId, ref: 'OfficeLocation', default: null },
    clockInApproval: { type: approvalSchema, default: () => ({ status: 'NOT_REQUIRED' }) },
    clockInNote: { type: String, trim: true, default: '' },
    clockInRequestId: { type: String, trim: true, default: null },

    clockOutAt: { type: Date, default: null },
    clockOutLocation: { type: punchLocationSchema, default: null },
    clockOutPresence: { type: String, enum: [...PRESENCE_TYPES, null], default: null },
    clockOutOfficeId: { type: mongoose.Schema.Types.ObjectId, ref: 'OfficeLocation', default: null },
    clockOutApproval: { type: approvalSchema, default: () => ({ status: 'NOT_REQUIRED' }) },
    clockOutNote: { type: String, trim: true, default: '' },
    clockOutRequestId: { type: String, trim: true, default: null },

    workedMinutes: { type: Number, default: null },
    dutySessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'DutySession', default: null },
    autoClosedReason: { type: String, trim: true, default: null },
    audit: { type: [auditEntrySchema], default: [] },
  },
  { timestamps: true, versionKey: false }
);

// Only one OPEN session per user at a time
attendanceSessionSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { state: 'OPEN' } }
);
// Idempotency for clientRequestId on clock-in
attendanceSessionSchema.index(
  { userId: 1, clockInRequestId: 1 },
  { unique: true, partialFilterExpression: { clockInRequestId: { $type: 'string' } } }
);
attendanceSessionSchema.index({ userId: 1, workDate: -1 });
attendanceSessionSchema.index({ workDate: -1, state: 1 });
attendanceSessionSchema.index({ 'clockInApproval.status': 1, workDate: -1 });
attendanceSessionSchema.index({ 'clockOutApproval.status': 1, workDate: -1 });

const AttendanceSession = mongoose.model('AttendanceSession', attendanceSessionSchema);

module.exports = {
  AttendanceSession,
  SESSION_STATES,
  PRESENCE_TYPES,
  APPROVAL_STATUSES,
  SESSION_SOURCES,
};
