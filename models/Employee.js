const mongoose = require('mongoose');

const EMPLOYMENT_STATUSES = Object.freeze(['ACTIVE', 'ON_NOTICE', 'EXITED']);

const employeeSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    employeeCode: { type: String, required: true, unique: true, trim: true },
    departmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Department', default: null },
    designationId: { type: mongoose.Schema.Types.ObjectId, ref: 'Designation', default: null },
    joiningDate: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    exitDate: { type: String, match: /^\d{4}-\d{2}-\d{2}$/, default: null },
    reportingManagerId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', default: null },
    contact: {
      email: { type: String, trim: true, lowercase: true, default: '' },
      address: { type: String, trim: true, maxlength: 500, default: '' },
      emergencyName: { type: String, trim: true, maxlength: 120, default: '' },
      emergencyMobile: { type: String, trim: true, maxlength: 20, default: '' },
    },
    employmentStatus: { type: String, enum: EMPLOYMENT_STATUSES, default: 'ACTIVE' },
    workLocation: { type: String, trim: true, maxlength: 150, default: '' },
    baseLocation: { type: String, trim: true, maxlength: 150, default: '' },
    shiftId: { type: mongoose.Schema.Types.ObjectId, ref: 'Shift', default: null },
    history: [
      {
        action: { type: String, required: true },
        by: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
        at: { type: Date, default: Date.now },
        note: { type: String, default: '' },
      },
    ],
  },
  { timestamps: true, versionKey: false }
);

employeeSchema.index({ employmentStatus: 1 });
employeeSchema.index({ reportingManagerId: 1 });

const Employee = mongoose.model('Employee', employeeSchema);
module.exports = { Employee, EMPLOYMENT_STATUSES };
