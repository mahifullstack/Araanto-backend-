const Notification = require('../models/Notification');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');

async function createNotificationSafe(payload) {
  try {
    return await Notification.create(payload);
  } catch (err) {
    if (err.code === 11000) {
      return null; // deduplicated
    }
    throw err;
  }
}

async function listMyNotifications({ userId, unreadOnly = false, page = 1, limit = 20 }) {
  const filter = { userId };
  if (unreadOnly) filter.readAt = null;
  const skip = (page - 1) * limit;

  const [notifications, total] = await Promise.all([
    Notification.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Notification.countDocuments(filter),
  ]);

  return {
    notifications,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getUnreadCount(userId) {
  return Notification.countDocuments({ userId, readAt: null });
}

async function markRead({ userId, id }) {
  const notif = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { $set: { readAt: new Date() } },
    { new: true }
  );
  if (!notif) {
    throw new AppError('Notification not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return notif;
}

async function markComplete({ userId, id }) {
  const now = new Date();
  const notif = await Notification.findOneAndUpdate(
    { _id: id, userId },
    { $set: { completedAt: now, readAt: now } },
    { new: true }
  );
  if (!notif) {
    throw new AppError('Notification not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return notif;
}

module.exports = {
  createNotificationSafe,
  listMyNotifications,
  getUnreadCount,
  markRead,
  markComplete,
};
