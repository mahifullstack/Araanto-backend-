const { env } = require('../../../config/env');

/**
 * SMS adapter placeholder until Araanto selects a DLT-registered SMS provider.
 */
async function sendSms() {
  if (!env.SMS_NOTIFY_ENABLED) {
    return { skipped: true, reason: 'SMS_NOTIFY_DISABLED' };
  }
  return { skipped: true, reason: 'SMS_PROVIDER_NOT_CONFIGURED' };
}

module.exports = { sendSms };
