const { env } = require('../../../config/env');
const { DeviceToken } = require('../../../models/DeviceToken');

let firebaseApp = null;

function getFirebaseMessaging() {
  if (!env.PUSH_ENABLED || !env.FIREBASE_SERVICE_ACCOUNT_PATH) return null;
  if (!firebaseApp) {
    const admin = require('firebase-admin');
    // eslint-disable-next-line import/no-dynamic-require, global-require
    const serviceAccount = require(env.FIREBASE_SERVICE_ACCOUNT_PATH);
    firebaseApp = admin.apps.length
      ? admin.apps[0]
      : admin.initializeApp({ credential: admin.credential.cert(serviceAccount) });
  }
  const admin = require('firebase-admin');
  return admin.messaging(firebaseApp);
}

async function sendPush({ userId, title, body }) {
  if (!env.PUSH_ENABLED) {
    return { skipped: true, reason: 'PUSH_DISABLED' };
  }
  const tokens = await DeviceToken.find({ userId }).lean();
  if (tokens.length === 0) {
    return { skipped: true, reason: 'NO_DEVICE_TOKENS' };
  }
  const messaging = getFirebaseMessaging();
  if (!messaging) {
    return { skipped: true, reason: 'FIREBASE_NOT_CONFIGURED' };
  }

  let sentCount = 0;
  for (const t of tokens) {
    try {
      await messaging.send({
        token: t.token,
        notification: { title, body },
      });
      sentCount += 1;
    } catch (err) {
      const code = err?.code || '';
      if (code.includes('registration-token-not-registered') || code.includes('invalid-argument')) {
        await DeviceToken.deleteOne({ _id: t._id });
      }
    }
  }
  return { sent: sentCount > 0, providerMessageId: `fcm:${sentCount}` };
}

module.exports = { sendPush };
