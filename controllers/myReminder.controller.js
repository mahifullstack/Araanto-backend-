const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { Reminder } = require('../models/Reminder');
const { ReminderAssignment } = require('../models/ReminderAssignment');

const listMyReminders = asyncHandler(async (req, res) => {
  const now = new Date();
  const filter = { recipientId: req.user.id };
  if (req.query.status === 'pending') filter.status = 'PENDING';
  if (req.query.status === 'completed') filter.status = 'COMPLETED';
  if (req.query.status === 'overdue') {
    filter.status = 'PENDING';
    filter.dueAt = { $lt: now };
  }
  const items = await ReminderAssignment.find(filter)
    .populate('reminderId', 'title description priority dueAt status')
    .sort({ dueAt: 1 })
    .limit(100)
    .lean();

  const data = items.map((a) => ({
    ...a,
    isOverdue: a.status === 'PENDING' && a.dueAt < now,
  }));
  return sendSuccess(res, { message: 'My reminders fetched', data: { items: data } });
});

const getMyReminderCounts = asyncHandler(async (req, res) => {
  const now = new Date();
  const [pending, completed, overdue] = await Promise.all([
    ReminderAssignment.countDocuments({ recipientId: req.user.id, status: 'PENDING' }),
    ReminderAssignment.countDocuments({ recipientId: req.user.id, status: 'COMPLETED' }),
    ReminderAssignment.countDocuments({ recipientId: req.user.id, status: 'PENDING', dueAt: { $lt: now } }),
  ]);
  return sendSuccess(res, { message: 'My reminder counts fetched', data: { pending, completed, overdue } });
});

const completeMyReminder = asyncHandler(async (req, res) => {
  const doc = await ReminderAssignment.findOneAndUpdate(
    { _id: req.params.assignmentId, recipientId: req.user.id, status: 'PENDING' },
    { $set: { status: 'COMPLETED', completedAt: new Date(), note: req.body.note || '' } },
    { new: true }
  );
  if (!doc) throw new AppError('Pending reminder assignment not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Reminder marked completed', data: { assignment: doc } });
});

const cancelReminder = asyncHandler(async (req, res) => {
  const doc = await Reminder.findByIdAndUpdate(
    req.params.id,
    { $set: { status: 'DONE', nextRunAt: null } },
    { new: true }
  );
  if (!doc) throw new AppError('Reminder not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Reminder cancelled', data: { reminder: doc } });
});

module.exports = {
  listMyReminders,
  getMyReminderCounts,
  completeMyReminder,
  cancelReminder,
};
