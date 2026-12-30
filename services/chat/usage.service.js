const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { getIstDateKey } = require('../../utils/dates');
const { ChatUsage } = require('../../models/ChatUsage');

async function incrementAtomic(dayIST, scope, limit) {
  const doc = await ChatUsage.findOneAndUpdate(
    { dayIST, scope, requests: { $lt: limit } },
    { $inc: { requests: 1 } },
    { upsert: false, new: true }
  );
  if (doc) return doc;

  // Try creating initial row if missing
  try {
    return await ChatUsage.create({ dayIST, scope, requests: 1 });
  } catch (err) {
    if (err && err.code === 11000) {
      // Re-check atomic conditional increment in case another request raced on create
      const retry = await ChatUsage.findOneAndUpdate(
        { dayIST, scope, requests: { $lt: limit } },
        { $inc: { requests: 1 } },
        { new: true }
      );
      if (retry) return retry;
      return null;
    }
    throw err;
  }
}

/**
 * Atomically reserves 1 request for both the user and GLOBAL before calling the provider.
 */
async function reserveUsage(userId) {
  const dayIST = getIstDateKey();
  const userDoc = await incrementAtomic(dayIST, String(userId), env.CHATBOT_USER_DAILY_LIMIT);
  if (!userDoc) {
    throw new AppError(
      'Daily chat message limit reached',
      429,
      ERROR_CODES.CHAT_LIMIT_REACHED
    );
  }

  const globalDoc = await incrementAtomic(dayIST, 'GLOBAL', env.CHATBOT_GLOBAL_DAILY_LIMIT);
  if (!globalDoc) {
    await ChatUsage.updateOne(
      { dayIST, scope: String(userId), requests: { $gt: 0 } },
      { $inc: { requests: -1 } }
    );
    throw new AppError(
      'Service daily chat limit reached. Please try again tomorrow.',
      429,
      ERROR_CODES.CHAT_LIMIT_REACHED
    );
  }

  return dayIST;
}

async function releaseUserUsage(dayIST, userId) {
  await Promise.all([
    ChatUsage.updateOne(
      { dayIST, scope: String(userId), requests: { $gt: 0 } },
      { $inc: { requests: -1 } }
    ),
    ChatUsage.updateOne(
      { dayIST, scope: 'GLOBAL', requests: { $gt: 0 } },
      { $inc: { requests: -1 } }
    ),
  ]);
}

async function recordTokens(dayIST, userId, inputTokens = 0, outputTokens = 0) {
  await Promise.all([
    ChatUsage.updateOne(
      { dayIST, scope: String(userId) },
      { $inc: { inputTokens, outputTokens } }
    ),
    ChatUsage.updateOne(
      { dayIST, scope: 'GLOBAL' },
      { $inc: { inputTokens, outputTokens } }
    ),
  ]);
}

async function getRemainingToday(userId) {
  const dayIST = getIstDateKey();
  const doc = await ChatUsage.findOne({ dayIST, scope: String(userId) }).lean();
  const used = doc?.requests || 0;
  return Math.max(0, env.CHATBOT_USER_DAILY_LIMIT - used);
}

async function getUsageReport({ from, to }) {
  const filter = { scope: 'GLOBAL' };
  if (from || to) {
    filter.dayIST = {};
    if (from) filter.dayIST.$gte = from;
    if (to) filter.dayIST.$lte = to;
  }
  return ChatUsage.find(filter).sort({ dayIST: -1 }).lean();
}

module.exports = {
  reserveUsage,
  releaseUserUsage,
  recordTokens,
  getRemainingToday,
  getUsageReport,
};
