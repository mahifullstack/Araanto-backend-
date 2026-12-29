const { env } = require('../../config/env');
const { logger } = require('../../config/logger');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');

/**
 * Formats an E.164 mobile number (e.g. +919876543210) to digits-only for OpenWA-OTP (919876543210).
 */
function formatPhoneForOpenWa(mobile) {
  return String(mobile || '').replace(/\D/g, '');
}

function getOpenWaConfig() {
  const baseUrl = env.WA_OTP_BASE_URL.replace(/\/+$/, '');
  const appSlug = env.WA_OTP_APP_SLUG;
  const apiKey = env.WA_OTP_API_KEY;

  if (!baseUrl || !appSlug || !apiKey) {
    throw new Error(
      'WhatsApp OTP provider is missing WA_OTP_BASE_URL, WA_OTP_APP_SLUG, or WA_OTP_API_KEY'
    );
  }

  return { baseUrl, appSlug, apiKey };
}

async function postOpenWa(endpoint, body) {
  const { baseUrl, appSlug, apiKey } = getOpenWaConfig();
  const url = `${baseUrl}/api/v1/apps/${encodeURIComponent(appSlug)}/${endpoint}`;

  const response = await fetch(url, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'x-api-key': apiKey,
    },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(10000),
  });

  let data = null;
  try {
    data = await response.json();
  } catch (_err) {
    data = null;
  }

  return { response, data };
}

/**
 * Calls OpenWA-OTP POST /api/v1/apps/:app/send-otp.
 * OpenWA-OTP generates, hashes, and sends the OTP on WhatsApp (never returns the OTP).
 */
async function sendOtp({ mobile, purpose }) {
  const phone = formatPhoneForOpenWa(mobile);
  const { response, data } = await postOpenWa('send-otp', { phone });

  if (!response.ok || !data || data.ok !== true) {
    const errMsg = (data && (data.message || data.error)) || `HTTP ${response.status}`;
    logger.error('WhatsApp send-otp failed', {
      status: response.status,
      purpose,
      reason: errMsg,
    });
    throw new AppError(
      'Failed to send OTP on WhatsApp',
      response.status === 429 ? 429 : 503,
      response.status === 429 ? ERROR_CODES.OTP_LIMIT_REACHED : ERROR_CODES.SMS_SEND_FAILED
    );
  }

  logger.info('WhatsApp send-otp delivered', {
    purpose,
    messageId: data.messageId || null,
    expiresIn: data.expiresIn || null,
  });

  return {
    sent: true,
    provider: 'whatsapp',
    expiresIn: data.expiresIn || null,
    messageId: data.messageId || null,
  };
}

/**
 * Calls OpenWA-OTP POST /api/v1/apps/:app/verify-otp.
 */
async function verifyOtp({ mobile, otp, purpose }) {
  const phone = formatPhoneForOpenWa(mobile);
  const { response, data } = await postOpenWa('verify-otp', { phone, otp });

  if (response.ok && data && data.ok === true && data.verified === true) {
    return {
      verified: true,
      provider: 'whatsapp',
    };
  }

  const errMsg = ((data && (data.message || data.error)) || '').toString();

  if (response.status === 429) {
    throw new AppError(
      'Too many OTP verification attempts, please request a new OTP',
      429,
      ERROR_CODES.OTP_LIMIT_REACHED
    );
  }

  if (response.status >= 500) {
    logger.error('WhatsApp verify-otp server error', {
      status: response.status,
      purpose,
      reason: errMsg || `HTTP ${response.status}`,
    });
    throw new AppError('OTP verification service unavailable', 503, ERROR_CODES.SMS_SEND_FAILED);
  }

  if (/expir/i.test(errMsg)) {
    throw new AppError('OTP has expired', 401, ERROR_CODES.OTP_EXPIRED);
  }

  throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
}

/**
 * Compatibility alias for services calling sendSms.
 */
async function sendSms({ mobile, purpose }) {
  return sendOtp({ mobile, purpose });
}

module.exports = {
  sendOtp,
  verifyOtp,
  sendSms,
  formatPhoneForOpenWa,
};
