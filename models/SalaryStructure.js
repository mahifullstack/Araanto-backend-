const mongoose = require('mongoose');

const salaryComponentSchema = new mongoose.Schema(
  {
    code: { type: String, required: true, trim: true, uppercase: true, maxlength: 40 },
    label: { type: String, required: true, trim: true, maxlength: 120 },
    type: { type: String, enum: ['EARNING', 'DEDUCTION'], required: true },
    amountPaise: { type: Number, required: true, min: 0 },
    prorate: { type: Boolean, default: true },
  },
  { _id: false }
);

const salaryStructureSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    effectiveFrom: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    components: { type: [salaryComponentSchema], default: [] },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

salaryStructureSchema.index({ employeeId: 1, effectiveFrom: 1 }, { unique: true });

const SalaryStructure = mongoose.model('SalaryStructure', salaryStructureSchema);
module.exports = { SalaryStructure };
