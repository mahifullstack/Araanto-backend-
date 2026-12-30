const Notification = require('../../../models/Notification');

async function sendInApp({ userId, type, title, message, refModel = null, refId = null, dedupeKey }) {
  try {
    const doc = await Notification.create({
      userId,
      type,
      title,
      message,
      refModel,
      refId,
      dedupeKey,
    });
    return { created: true, notification: doc };
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await Notification.findOne({ dedupeKey });
      return { created: false, notification: existing };
    }
    throw err;
  }
}

module.exports = { sendInApp };
