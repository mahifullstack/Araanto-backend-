const crypto = require('crypto');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Otp, OTP_PURPOSES } = require('../models/Otp');
const smsService = require('./sms');

const EXTERNAL_WHATSAPP_HASH = 'EXTERNAL_WA_OTP';

function generateOtpCode(length = env.OTP_LENGTH) {
  let code = '';
  for (let i = 0; i < length; i += 1) {
    code += String(crypto.randomInt(0, 10));
  }
  return code;
}

function hashOtp({ mobile, purpose, code }) {
  return crypto
    .createHmac('sha256', env.OTP_SECRET)
    .update(`${mobile}:${purpose}:${code}`)
    .digest('hex');
}

function constantTimeEqualHex(hexA, hexB) {
  const bufA = Buffer.from(hexA, 'hex');
  const bufB = Buffer.from(hexB, 'hex');
  if (bufA.length !== bufB.length) {
    return false;
  }
  return crypto.timingSafeEqual(bufA, bufB);
}

async function issueAndSendOtp({ mobile, purpose, shouldSendSms = true }) {
  const now = new Date();
  const cooldownMs = env.OTP_RESEND_COOLDOWN_SECONDS * 1000;
  const oneHourAgo = new Date(now.getTime() - 60 * 60 * 1000);

  const latestOtp = await Otp.findOne({ mobile, purpose }).sort({ createdAt: -1 });
  if (latestOtp && now.getTime() - latestOtp.createdAt.getTime() < cooldownMs) {
    throw new AppError(
      'Please wait before requesting another OTP',
      429,
      ERROR_CODES.OTP_LIMIT_REACHED
    );
  }

  const hourlyCount = await Otp.countDocuments({
    mobile,
    purpose,
    createdAt: { $gte: oneHourAgo },
  });

  if (hourlyCount >= env.OTP_MAX_PER_HOUR) {
    throw new AppError(
      'Too many OTP requests, please try again later',
      429,
      ERROR_CODES.OTP_LIMIT_REACHED
    );
  }

  const expiresAt = new Date(now.getTime() + env.OTP_EXPIRY_MINUTES * 60 * 1000);

  if (!shouldSendSms) {
    // Store an already-consumed placeholder so rate limits apply identically without leaving a usable OTP
    await Otp.create({
      mobile,
      purpose,
      codeHash: hashOtp({ mobile, purpose, code: generateOtpCode() }),
      expiresAt,
      consumedAt: now,
    });
    return { sent: false };
  }

  // Void any prior unconsumed OTPs for this mobile+purpose
  await Otp.updateMany(
    { mobile, purpose, consumedAt: null },
    { $set: { consumedAt: now } }
  );

  const useExternalWhatsApp = env.SMS_PROVIDER === 'whatsapp';
  const code = useExternalWhatsApp ? null : generateOtpCode();
  const codeHash = useExternalWhatsApp
    ? EXTERNAL_WHATSAPP_HASH
    : hashOtp({ mobile, purpose, code });

  const otpDoc = await Otp.create({
    mobile,
    purpose,
    codeHash,
    expiresAt,
  });

  try {
    if (useExternalWhatsApp) {
      await smsService.sendOtp({ mobile, purpose });
    } else {
      await smsService.sendSms({
        mobile,
        purpose,
        otp: code,
        message: `Your Araanto verification code is ${code}. Valid for ${env.OTP_EXPIRY_MINUTES} minutes.`,
      });
    }
  } catch (err) {
    await Otp.deleteOne({ _id: otpDoc._id });
    if (err instanceof AppError) {
      throw err;
    }
    throw new AppError('Failed to send OTP SMS', 503, ERROR_CODES.SMS_SEND_FAILED);
  }

  return { sent: true };
}

async function verifyOtp({ mobile, purpose, code }) {
  const now = new Date();
  const latestOtp = await Otp.findOne({
    mobile,
    purpose,
    consumedAt: null,
  }).sort({ createdAt: -1 });

  if (!latestOtp) {
    throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
  }

  if (latestOtp.expiresAt <= now) {
    throw new AppError('OTP has expired', 401, ERROR_CODES.OTP_EXPIRED);
  }

  const incremented = await Otp.findOneAndUpdate(
    {
      _id: latestOtp._id,
      consumedAt: null,
      attempts: { $lt: env.OTP_MAX_ATTEMPTS },
    },
    { $inc: { attempts: 1 } },
    { new: true }
  );

  if (!incremented) {
    throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
  }

  if (incremented.codeHash === EXTERNAL_WHATSAPP_HASH) {
    await smsService.verifyOtp({ mobile, otp: code, purpose });
  } else {
    const expectedHash = hashOtp({ mobile, purpose, code });
    if (!constantTimeEqualHex(expectedHash, incremented.codeHash)) {
      throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
    }
  }

  const consumed = await Otp.findOneAndUpdate(
    { _id: latestOtp._id, consumedAt: null },
    { $set: { consumedAt: new Date() } },
    { new: true }
  );

  if (!consumed) {
    throw new AppError('Invalid OTP', 401, ERROR_CODES.OTP_INVALID);
  }

  return consumed;
}

module.exports = {
  OTP_PURPOSES,
  generateOtpCode,
  hashOtp,
  issueAndSendOtp,
  verifyOtp,
};
