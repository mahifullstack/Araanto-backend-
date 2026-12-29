const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const notificationService = require('../services/notification.service');

const listNotifications = asyncHandler(async (req, res) => {
  const result = await notificationService.listMyNotifications({
    userId: req.user.id,
    unreadOnly: req.query.unread === 'true',
    page: Number(req.query.page) || 1,
    limit: Math.min(Number(req.query.limit) || 20, 100),
  });
  return sendSuccess(res, {
    message: 'Notifications fetched successfully',
    data: { notifications: result.notifications },
    meta: result.meta,
  });
});

const getUnreadCount = asyncHandler(async (req, res) => {
  const count = await notificationService.getUnreadCount(req.user.id);
  return sendSuccess(res, {
    message: 'Unread count fetched',
    data: { unreadCount: count },
  });
});

const markRead = asyncHandler(async (req, res) => {
  const notification = await notificationService.markRead({
    userId: req.user.id,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Notification marked as read',
    data: { notification },
  });
});

const markComplete = asyncHandler(async (req, res) => {
  const notification = await notificationService.markComplete({
    userId: req.user.id,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Notification marked as complete',
    data: { notification },
  });
});

module.exports = {
  listNotifications,
  getUnreadCount,
  markRead,
  markComplete,
};
