const { rateLimit } = require('express-rate-limit');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const { sendError } = require('../utils/response');

function createLimiter({ windowMs, max, message }) {
  return rateLimit({
    windowMs,
    max,
    standardHeaders: true,
    legacyHeaders: false,
    validate: { forwardedHeader: false },
    skip: (req) => env.NODE_ENV === 'test' && req.headers['x-test-rate-limit'] !== 'true',
    handler: (req, res) => {
      return sendError(res, {
        statusCode: 429,
        message,
        code: ERROR_CODES.RATE_LIMITED,
        requestId: req.requestId,
      });
    },
  });
}

const globalRateLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 1000,
  message: 'Too many requests, please try again later',
});

const authLoginLimiter = createLimiter({
  windowMs: 15 * 60 * 1000,
  max: 100,
  message: 'Too many authentication attempts, please try again later',
});

const otpRequestLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: 100,
  message: 'Too many OTP requests, please try again later',
});

const enquiryLimiter = createLimiter({
  windowMs: 60 * 60 * 1000,
  max: env.ENQUIRY_MAX_PER_HOUR,
  message: 'Too many enquiries submitted, please try again later',
});

module.exports = {
  globalRateLimiter,
  authLoginLimiter,
  otpRequestLimiter,
  enquiryLimiter,
};
