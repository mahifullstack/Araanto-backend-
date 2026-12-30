const { env } = require('../../config/env');
const User = require('../../models/User');
const { NotificationSetting, DEFAULT_EVENT_CHANNELS } = require('../../models/NotificationSetting');
const { NotificationOutbox } = require('../../models/NotificationOutbox');
const { renderTemplate } = require('./templates');
const { sendInApp } = require('./channels/inApp');

async function getSettingsDoc() {
  let doc = await NotificationSetting.findOne({ key: 'GLOBAL' }).lean();
  if (!doc) {
    doc = { key: 'GLOBAL', events: {}, googleReviewUrl: '' };
  }
  return doc;
}

/**
 * Stores an in-app notification and queues enabled outbox rows.
 * NEVER throws to callers so business writes cannot fail due to notifications.
 */
async function notify(eventKey, data = {}) {
  try {
    const userId = data.userId;
    if (!userId) return { skipped: true };

    const recordId = data.refId || data.recordId || 'none';
    const version = data.version || 1;
    const dedupeKey = data.dedupeKey || `${eventKey}:${recordId}:v${version}`;

    const rendered = renderTemplate(eventKey, data);
    const { notification, created } = await sendInApp({
      userId,
      type: eventKey,
      title: rendered.title,
      message: rendered.message,
      refModel: data.refModel || null,
      refId: data.refId || null,
      dedupeKey,
    });

    if (!created || !notification) return { duplicate: true };

    const [settings, user] = await Promise.all([
      getSettingsDoc(),
      User.findById(userId).select('notifyPrefs mobile').lean(),
    ]);

    const eventCfg = {
      ...DEFAULT_EVENT_CHANNELS,
      ...(settings.events?.[eventKey] || {}),
    };
    const prefs = user?.notifyPrefs || { push: true, sms: true, whatsapp: true };

    const channelMap = [
      { channel: 'PUSH', enabled: env.PUSH_ENABLED && eventCfg.push && prefs.push !== false },
      { channel: 'SMS', enabled: env.SMS_NOTIFY_ENABLED && eventCfg.sms && prefs.sms !== false && Boolean(user?.mobile) },
      { channel: 'WHATSAPP', enabled: env.WHATSAPP_NOTIFY_ENABLED && eventCfg.whatsapp && prefs.whatsapp !== false && Boolean(user?.mobile) },
    ];

    for (const c of channelMap) {
      if (!c.enabled) continue;
      await NotificationOutbox.create({
        notificationId: notification._id,
        userId,
        eventKey,
        channel: c.channel,
        title: rendered.title,
        body: rendered.lockScreenBody,
        status: 'PENDING',
        dedupeKey: `${dedupeKey}:${c.channel}`,
      }).catch(() => {});
    }

    return { created: true, notificationId: String(notification._id) };
  } catch {
    return { error: true };
  }
}

module.exports = { notify, getSettingsDoc };
