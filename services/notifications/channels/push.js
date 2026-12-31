const fs = require('fs');
const path = require('path');
const { env } = require('../../../config/env');
const { DeviceToken } = require('../../../models/DeviceToken');

let firebaseApp = null;

function loadServiceAccount() {
  if (env.FIREBASE_SERVICE_ACCOUNT_JSON) {
    return JSON.parse(env.FIREBASE_SERVICE_ACCOUNT_JSON);
  }
  if (env.FIREBASE_SERVICE_ACCOUNT_PATH) {
    const resolved = path.resolve(process.cwd(), env.FIREBASE_SERVICE_ACCOUNT_PATH);
    return JSON.parse(fs.readFileSync(resolved, 'utf8'));
  }
  return null;
}

function getFirebaseMessaging() {
  if (!env.PUSH_ENABLED) return null;
  if (!env.FIREBASE_SERVICE_ACCOUNT_JSON && !env.FIREBASE_SERVICE_ACCOUNT_PATH) return null;
  const { getApps, initializeApp, cert } = require('firebase-admin/app');
  const { getMessaging } = require('firebase-admin/messaging');
  if (!firebaseApp) {
    const existing = getApps();
    if (existing.length > 0) {
      firebaseApp = existing[0];
    } else {
      const serviceAccount = loadServiceAccount();
      if (!serviceAccount) return null;
      firebaseApp = initializeApp({ credential: cert(serviceAccount) });
    }
  }
  return getMessaging(firebaseApp);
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

module.exports = { sendPush, getFirebaseMessaging };
