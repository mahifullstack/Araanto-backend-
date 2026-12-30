const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const webhookService = require('../services/video/webhook.service');

function timingSafeMatch(provided, expected) {
  if (!provided || !expected) return false;
  const a = Buffer.from(String(provided));
  const b = Buffer.from(String(expected));
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
}

const handlePopinWebhook = asyncHandler(async (req, res) => {
  if (!env.POPIN_WEBHOOK_KEY) {
    throw new AppError('Webhook key not configured', 503, ERROR_CODES.VIDEO_UNAVAILABLE);
  }
  const providedKey = req.headers['x-api-key'];
  if (!timingSafeMatch(providedKey, env.POPIN_WEBHOOK_KEY)) {
    throw new AppError('Invalid webhook API key', 401, ERROR_CODES.AUTH_REQUIRED);
  }

  const rawBodyString = JSON.stringify(req.body || {});
  const result = await webhookService.processWebhook(rawBodyString, req.body || {});
  return res.status(200).json({ success: true, data: result });
});

module.exports = { handlePopinWebhook };
