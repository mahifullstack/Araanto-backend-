const { env } = require('../../config/env');
const consoleProvider = require('./console.provider');
const whatsappProvider = require('./whatsapp.provider');

const providers = {
  console: consoleProvider,
  whatsapp: whatsappProvider,
};

function getSmsProvider() {
  const provider = providers[env.SMS_PROVIDER];
  if (!provider) {
    throw new Error(`Unsupported SMS provider: ${env.SMS_PROVIDER}`);
  }
  return provider;
}

async function sendSms(payload) {
  const provider = getSmsProvider();
  return provider.sendSms(payload);
}

async function sendOtp(payload) {
  const provider = getSmsProvider();
  if (typeof provider.sendOtp === 'function') {
    return provider.sendOtp(payload);
  }
  return provider.sendSms(payload);
}

async function verifyOtp(payload) {
  const provider = getSmsProvider();
  if (typeof provider.verifyOtp === 'function') {
    return provider.verifyOtp(payload);
  }
  return null;
}

module.exports = {
  sendSms,
  sendOtp,
  verifyOtp,
  getSmsProvider,
};
