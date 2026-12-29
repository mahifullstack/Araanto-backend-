const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const reminderService = require('../services/reminder.service');

const listReminders = asyncHandler(async (_req, res) => {
  const reminders = await reminderService.listReminders();
  return sendSuccess(res, {
    message: 'Reminders fetched successfully',
    data: { reminders },
  });
});

const createReminder = asyncHandler(async (req, res) => {
  const reminder = await reminderService.createReminder({
    actor: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Reminder created successfully',
    data: { reminder },
  });
});

const updateReminder = asyncHandler(async (req, res) => {
  const reminder = await reminderService.updateReminder(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Reminder updated successfully',
    data: { reminder },
  });
});

module.exports = {
  listReminders,
  createReminder,
  updateReminder,
};
