const mongoose = require('mongoose');

const PAYROLL_RUN_STATUSES = Object.freeze(['DRAFT', 'REVIEW', 'FINALIZED']);

const payrollRunSchema = new mongoose.Schema(
  {
    month: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}$/ },
    status: { type: String, enum: PAYROLL_RUN_STATUSES, default: 'DRAFT' },
    policySnapshot: { type: mongoose.Schema.Types.Mixed, default: null },
    warnings: [
      {
        code: { type: String, required: true },
        message: { type: String, required: true },
        employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
        blocking: { type: Boolean, default: false },
      },
    ],
    preparedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    finalizedAt: { type: Date, default: null },
    reopenHistory: [
      {
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        at: { type: Date, default: Date.now },
        reason: { type: String, required: true, trim: true, maxlength: 500 },
      },
    ],
    auditLog: [
      {
        action: { type: String, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
    version: { type: Number, default: 1 },
  },
  { timestamps: true, versionKey: false }
);

const PayrollRun = mongoose.model('PayrollRun', payrollRunSchema);
module.exports = { PayrollRun, PAYROLL_RUN_STATUSES };
