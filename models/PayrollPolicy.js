const mongoose = require('mongoose');

const PRORATION_BASES = Object.freeze(['CALENDAR_DAYS', 'WORKING_DAYS', 'FIXED_30']);

const payrollPolicySchema = new mongoose.Schema(
  {
    effectiveFrom: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}$/ },
    prorationBasis: { type: String, enum: PRORATION_BASES, required: true },
    paidWeeklyOff: { type: Boolean, default: true },
    paidHoliday: { type: Boolean, default: true },
    overtimeEnabled: { type: Boolean, default: false },
    overtimeRatePaisePerHour: { type: Number, min: 0, default: 0 },
    lateRuleEnabled: { type: Boolean, default: false },
    lateCountPerHalfDay: { type: Number, min: 1, default: 3 },
    roundingPaise: { type: Number, min: 1, default: 100 }, // e.g. 100 = round to nearest Re 1
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

const PayrollPolicy = mongoose.model('PayrollPolicy', payrollPolicySchema);
module.exports = { PayrollPolicy, PRORATION_BASES };
