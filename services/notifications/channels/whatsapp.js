const { env } = require('../../../config/env');

/**
 * WhatsApp notification adapter placeholder until approved templates & provider are confirmed.
 */
async function sendWhatsApp() {
  if (!env.WHATSAPP_NOTIFY_ENABLED) {
    return { skipped: true, reason: 'WHATSAPP_NOTIFY_DISABLED' };
  }
  return { skipped: true, reason: 'WHATSAPP_TEMPLATE_NOT_CONFIGURED' };
}

module.exports = { sendWhatsApp };
