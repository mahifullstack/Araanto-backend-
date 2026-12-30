const mongoose = require('mongoose');

const reminderAssignmentSchema = new mongoose.Schema(
  {
    reminderId: { type: mongoose.Schema.Types.ObjectId, ref: 'Reminder', required: true },
    recipientId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    occurrenceAt: { type: Date, required: true },
    dueAt: { type: Date, required: true },
    status: { type: String, enum: ['PENDING', 'COMPLETED'], default: 'PENDING' },
    completedAt: { type: Date, default: null },
    note: { type: String, trim: true, maxlength: 500, default: '' },
  },
  { timestamps: true, versionKey: false }
);

reminderAssignmentSchema.index({ reminderId: 1, recipientId: 1, occurrenceAt: 1 }, { unique: true });
reminderAssignmentSchema.index({ recipientId: 1, status: 1, dueAt: 1 });

const ReminderAssignment = mongoose.model('ReminderAssignment', reminderAssignmentSchema);
module.exports = { ReminderAssignment };
