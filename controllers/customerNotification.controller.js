const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const Notification = require('../models/Notification');
const { DeviceToken } = require('../models/DeviceToken');
const { NotificationSetting } = require('../models/NotificationSetting');
const User = require('../models/User');
const outboxService = require('../services/notifications/outbox.service');

const listMyNotifications = asyncHandler(async (req, res) => {
  const page = Math.max(1, Number(req.query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(req.query.limit) || 20));
  const filter = { userId: req.user.id };
  if (req.query.unread === 'true') filter.readAt = null;
  const [items, total] = await Promise.all([
    Notification.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Notification.countDocuments(filter),
  ]);
  return sendSuccess(res, {
    message: 'Notifications fetched',
    data: { items },
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  });
});

const getUnreadCount = asyncHandler(async (req, res) => {
  const count = await Notification.countDocuments({ userId: req.user.id, readAt: null });
  return sendSuccess(res, { message: 'Unread count fetched', data: { count } });
});

const markRead = asyncHandler(async (req, res) => {
  const doc = await Notification.findOneAndUpdate(
    { _id: req.params.id, userId: req.user.id },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!doc) throw new AppError('Notification not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Notification marked read', data: { notification: doc } });
});

const markAllRead = asyncHandler(async (req, res) => {
  const result = await Notification.updateMany(
    { userId: req.user.id, readAt: null },
    { $set: { readAt: new Date() } }
  );
  return sendSuccess(res, {
    message: 'All notifications marked read',
    data: { modifiedCount: result.modifiedCount || 0 },
  });
});

const registerDevice = asyncHandler(async (req, res) => {
  // Move token to latest logged-in user atomically
  const device = await DeviceToken.findOneAndUpdate(
    { token: req.body.token },
    {
      $set: {
        userId: req.user.id,
        platform: req.body.platform,
        sessionFamilyId: req.user.sessionFamilyId || null,
        lastSeenAt: new Date(),
      },
    },
    { upsert: true, new: true }
  );
  return sendSuccess(res, { statusCode: 201, message: 'Device registered', data: { device } });
});

const removeDevice = asyncHandler(async (req, res) => {
  await DeviceToken.deleteOne({ userId: req.user.id, token: req.body.token });
  return sendSuccess(res, { message: 'Device removed', data: { removed: true } });
});

const getPrefs = asyncHandler(async (req, res) => {
  const user = await User.findById(req.user.id).select('notifyPrefs').lean();
  return sendSuccess(res, {
    message: 'Notification preferences fetched',
    data: { notifyPrefs: user?.notifyPrefs || { push: true, sms: true, whatsapp: true } },
  });
});

const updatePrefs = asyncHandler(async (req, res) => {
  const update = {};
  if (req.body.push !== undefined) update['notifyPrefs.push'] = req.body.push;
  if (req.body.sms !== undefined) update['notifyPrefs.sms'] = req.body.sms;
  if (req.body.whatsapp !== undefined) update['notifyPrefs.whatsapp'] = req.body.whatsapp;
  const user = await User.findByIdAndUpdate(
    req.user.id,
    { $set: update },
    { new: true }
  ).select('notifyPrefs');
  return sendSuccess(res, {
    message: 'Notification preferences updated',
    data: { notifyPrefs: user.notifyPrefs },
  });
});

const getSettings = asyncHandler(async (_req, res) => {
  const doc = (await NotificationSetting.findOne({ key: 'GLOBAL' }).lean()) || {
    key: 'GLOBAL',
    events: {},
    googleReviewUrl: '',
  };
  return sendSuccess(res, { message: 'Notification settings fetched', data: { settings: doc } });
});

const updateSettings = asyncHandler(async (req, res) => {
  const doc = await NotificationSetting.findOneAndUpdate(
    { key: 'GLOBAL' },
    { $set: { events: req.body.events, updatedBy: req.user.id } },
    { upsert: true, new: true }
  );
  return sendSuccess(res, { message: 'Notification settings updated', data: { settings: doc } });
});

const listDeliveries = asyncHandler(async (req, res) => {
  const items = await outboxService.listDeliveries(req.query);
  return sendSuccess(res, { message: 'Notification deliveries fetched', data: { items } });
});

const retryDelivery = asyncHandler(async (req, res) => {
  const doc = await outboxService.retryDelivery(req.params.id);
  if (!doc) throw new AppError('Delivery record not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Delivery queued for retry', data: { delivery: doc } });
});

module.exports = {
  listMyNotifications,
  getUnreadCount,
  markRead,
  markAllRead,
  registerDevice,
  removeDevice,
  getPrefs,
  updatePrefs,
  getSettings,
  updateSettings,
  listDeliveries,
  retryDelivery,
};
