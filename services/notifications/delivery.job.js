const { env } = require('../../config/env');
const { NotificationOutbox } = require('../../models/NotificationOutbox');
const { sendPush } = require('./channels/push');
const { sendSms } = require('./channels/sms');
const { sendWhatsApp } = require('./channels/whatsapp');
const { sendMock } = require('./channels/mock');

const LOCK_MS = 60 * 1000;

async function dispatchRow(row, useMock = false) {
  if (useMock) return sendMock(row);
  if (row.channel === 'PUSH') return sendPush(row);
  if (row.channel === 'SMS') return sendSms(row);
  return sendWhatsApp(row);
}

async function processOutboxBatch({ limit = 20, useMock = process.env.NODE_ENV === 'test' } = {}) {
  let processed = 0;
  let sent = 0;
  let failed = 0;
  const now = new Date();

  for (let i = 0; i < limit; i += 1) {
    const row = await NotificationOutbox.findOneAndUpdate(
      {
        $or: [
          { status: { $in: ['PENDING', 'FAILED'] }, nextAttemptAt: { $lte: now } },
          { status: 'SENDING', lockedUntil: { $lte: now } },
        ],
      },
      {
        $set: { status: 'SENDING', lockedUntil: new Date(now.getTime() + LOCK_MS) },
        $inc: { attempts: 1 },
      },
      { new: true }
    );

    if (!row) break;
    processed += 1;

    try {
      const result = await dispatchRow(row, useMock);
      if (result?.skipped) {
        row.status = 'SKIPPED';
        row.lastError = result.reason || 'SKIPPED';
      } else {
        row.status = 'SENT';
        row.providerMessageId = result?.providerMessageId || null;
        sent += 1;
      }
      row.lockedUntil = null;
      await row.save();
    } catch (err) {
      const maxAttempts = env.NOTIFY_MAX_ATTEMPTS || 5;
      row.status = row.attempts >= maxAttempts ? 'DEAD' : 'FAILED';
      row.lastError = String(err?.message || 'SEND_ERROR').slice(0, 300);
      row.nextAttemptAt = new Date(Date.now() + row.attempts * 30 * 1000);
      row.lockedUntil = null;
      await row.save();
      failed += 1;
    }
  }

  return { processed, sent, failed };
}

module.exports = { processOutboxBatch };
