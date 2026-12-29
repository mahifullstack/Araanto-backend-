const { env } = require('../../config/env');

/**
 * Console SMS provider for development and test environments only.
 */
async function sendSms({ mobile, message, otp, purpose }) {
  if (env.NODE_ENV === 'production') {
    throw new Error('Console SMS provider cannot be used in production');
  }

  if (env.NODE_ENV === 'development') {
    // eslint-disable-next-line no-console
    console.info(`[SMS][console] To: ${mobile} | Purpose: ${purpose} | OTP: ${otp} | ${message}`);
  }

  return { sent: true, provider: 'console' };
}

module.exports = {
  sendSms,
};
