const mongoose = require('mongoose');

const REGULARISATION_TYPES = Object.freeze([
  'MISSED_CLOCK_IN',
  'MISSED_CLOCK_OUT',
  'WRONG_TIME',
]);
const REGULARISATION_STATUSES = Object.freeze([
  'PENDING',
  'APPROVED',
  'REJECTED',
  'CANCELLED',
]);

const regularisationRequestSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    workDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    sessionId: { type: mongoose.Schema.Types.ObjectId, ref: 'AttendanceSession', default: null },
    type: { type: String, enum: REGULARISATION_TYPES, required: true },
    requestedClockInAt: { type: Date, default: null },
    requestedClockOutAt: { type: Date, default: null },
    reason: { type: String, required: true, trim: true, minlength: 5, maxlength: 500 },
    status: { type: String, enum: REGULARISATION_STATUSES, default: 'PENDING' },
    decidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    decidedAt: { type: Date, default: null },
    decisionRemarks: { type: String, trim: true, default: '', maxlength: 500 },
    resultingSessionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'AttendanceSession',
      default: null,
    },
  },
  { timestamps: true, versionKey: false }
);

// Only one PENDING regularisation per user + workDate + sessionId
regularisationRequestSchema.index(
  { userId: 1, workDate: 1, sessionId: 1 },
  { unique: true, partialFilterExpression: { status: 'PENDING' } }
);
regularisationRequestSchema.index({ userId: 1, createdAt: -1 });
regularisationRequestSchema.index({ status: 1, createdAt: -1 });

const RegularisationRequest = mongoose.model(
  'RegularisationRequest',
  regularisationRequestSchema
);

module.exports = {
  RegularisationRequest,
  REGULARISATION_TYPES,
  REGULARISATION_STATUSES,
};
