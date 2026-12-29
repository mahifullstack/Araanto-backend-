const mongoose = require('mongoose');

const DUTY_END_REASONS = Object.freeze(['USER', 'AUTO', 'CONSENT_WITHDRAWN', 'DEACTIVATED']);

const dutySessionSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    startedAt: { type: Date, required: true, default: Date.now },
    endedAt: { type: Date, default: null },
    endReason: { type: String, enum: DUTY_END_REASONS, default: null },
    source: { type: String, enum: ['MANUAL', 'ATTENDANCE'], default: 'MANUAL' },
  },
  { timestamps: true, versionKey: false }
);

dutySessionSchema.index(
  { userId: 1 },
  { unique: true, partialFilterExpression: { endedAt: null } }
);
dutySessionSchema.index({ userId: 1, startedAt: -1 });

const DutySession = mongoose.model('DutySession', dutySessionSchema);

module.exports = { DutySession, DUTY_END_REASONS };
