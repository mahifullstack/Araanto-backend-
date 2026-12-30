const mongoose = require('mongoose');

const REMINDER_KINDS = Object.freeze({ CUSTOM: 'CUSTOM', RULE: 'RULE' });
const REMINDER_RULES = Object.freeze({
  OVERDUE: 'OVERDUE',
  PENDING: 'PENDING',
  AREA: 'AREA',
  CATEGORY: 'CATEGORY',
  IDLE_ENGINEER: 'IDLE_ENGINEER',
});
const REMINDER_REPEATS = Object.freeze({
  ONCE: 'ONCE',
  INTERVAL: 'INTERVAL',
  DAILY: 'DAILY',
  WEEKLY: 'WEEKLY',
});
const REMINDER_STATUSES = Object.freeze({
  ACTIVE: 'ACTIVE',
  PAUSED: 'PAUSED',
  DONE: 'DONE',
});

const reminderSchema = new mongoose.Schema(
  {
    kind: { type: String, enum: Object.values(REMINDER_KINDS), required: true },
    ruleType: { type: String, enum: [...Object.values(REMINDER_RULES), null], default: null },
    title: { type: String, required: true, trim: true, maxlength: 150 },
    description: { type: String, trim: true, maxlength: 1000, default: '' },
    priority: { type: String, enum: ['LOW', 'NORMAL', 'HIGH'], default: 'NORMAL' },
    reminderType: { type: String, trim: true, default: null },
    dueAt: { type: Date, default: null },
    message: { type: String, required: true, trim: true, maxlength: 1000 },
    filters: {
      area: { type: String, trim: true, maxlength: 100, default: '' },
      serviceCategoryId: {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'ServiceCategory',
        default: null,
      },
      engineerIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
    },
    recipientIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'User', default: [] },
    repeat: { type: String, enum: Object.values(REMINDER_REPEATS), default: REMINDER_REPEATS.ONCE },
    intervalMinutes: { type: Number, default: null },
    timeOfDay: { type: String, default: null }, // HH:MM IST
    daysOfWeek: { type: [Number], default: [] }, // 0=Sun..6=Sat
    startAt: { type: Date, required: true, default: Date.now },
    endAt: { type: Date, default: null },
    nextRunAt: { type: Date, default: null, index: true },
    sound: { type: Boolean, default: false },
    status: {
      type: String,
      enum: Object.values(REMINDER_STATUSES),
      default: REMINDER_STATUSES.ACTIVE,
    },
    lockedUntil: { type: Date, default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

reminderSchema.index({ status: 1, nextRunAt: 1, lockedUntil: 1 });

const Reminder = mongoose.model('Reminder', reminderSchema);

module.exports = {
  Reminder,
  REMINDER_KINDS,
  REMINDER_RULES,
  REMINDER_REPEATS,
  REMINDER_STATUSES,
};
