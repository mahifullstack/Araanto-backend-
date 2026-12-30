const mongoose = require('mongoose');

const payslipLineSchema = new mongoose.Schema(
  {
    code: { type: String, required: true },
    label: { type: String, required: true },
    type: { type: String, enum: ['EARNING', 'DEDUCTION'], required: true },
    baseAmountPaise: { type: Number, default: 0 },
    calculatedPaise: { type: Number, required: true },
    prorated: { type: Boolean, default: false },
  },
  { _id: false }
);

const payslipAdjustmentSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['ADDITION', 'DEDUCTION'], required: true },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    amountPaise: { type: Number, required: true, min: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const payslipSchema = new mongoose.Schema(
  {
    runId: { type: mongoose.Schema.Types.ObjectId, ref: 'PayrollRun', required: true },
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    month: { type: String, required: true, match: /^\d{4}-\d{2}$/ },
    snapshot: { type: mongoose.Schema.Types.Mixed, default: {} },
    days: {
      calendar: { type: Number, default: 0 },
      working: { type: Number, default: 0 },
      present: { type: Number, default: 0 },
      halfDay: { type: Number, default: 0 },
      paidLeave: { type: Number, default: 0 },
      unpaidLeave: { type: Number, default: 0 },
      holiday: { type: Number, default: 0 },
      weeklyOff: { type: Number, default: 0 },
      absent: { type: Number, default: 0 },
      payable: { type: Number, default: 0 },
    },
    time: {
      workedMinutes: { type: Number, default: 0 },
      lateCount: { type: Number, default: null },
      earlyCount: { type: Number, default: null },
      shortMinutes: { type: Number, default: null },
      overtimeMinutes: { type: Number, default: null },
    },
    lines: { type: [payslipLineSchema], default: [] },
    adjustments: { type: [payslipAdjustmentSchema], default: [] },
    grossPaise: { type: Number, default: 0 },
    deductionPaise: { type: Number, default: 0 },
    netPaise: { type: Number, default: 0 },
    paymentStatus: { type: String, enum: ['PENDING', 'PAID', 'HOLD'], default: 'PENDING' },
    paidOn: { type: Date, default: null },
    paymentReference: { type: String, trim: true, maxlength: 150, default: '' },
    isPublished: { type: Boolean, default: false },
  },
  { timestamps: true, versionKey: false }
);

payslipSchema.index({ runId: 1, employeeId: 1 }, { unique: true });
payslipSchema.index({ userId: 1, isPublished: 1, month: -1 });

const Payslip = mongoose.model('Payslip', payslipSchema);
module.exports = { Payslip };
