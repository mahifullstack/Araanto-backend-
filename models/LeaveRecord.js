const mongoose = require('mongoose');

const leaveRecordSchema = new mongoose.Schema(
  {
    employeeId: { type: mongoose.Schema.Types.ObjectId, ref: 'Employee', required: true },
    date: { type: String, required: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    portion: { type: Number, enum: [0.5, 1], required: true },
    isPaid: { type: Boolean, required: true, default: true },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    enteredBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    isVoid: { type: Boolean, default: false },
    voidReason: { type: String, trim: true, maxlength: 500, default: '' },
    voidedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    voidedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

leaveRecordSchema.index(
  { employeeId: 1, date: 1 },
  { unique: true, partialFilterExpression: { isVoid: false } }
);

const LeaveRecord = mongoose.model('LeaveRecord', leaveRecordSchema);
module.exports = { LeaveRecord };
