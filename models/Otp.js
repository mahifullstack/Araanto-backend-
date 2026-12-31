const mongoose = require('mongoose');

const OTP_PURPOSES = Object.freeze({
  LOGIN: 'LOGIN',
  REGISTER: 'REGISTER',
  RESET_PASSWORD: 'RESET_PASSWORD',
  CUSTOMER_2FA: 'CUSTOMER_2FA',
  MOBILE_CHANGE: 'MOBILE_CHANGE',
});

const otpSchema = new mongoose.Schema(
  {
    mobile: {
      type: String,
      required: true,
      trim: true,
      index: true,
    },
    purpose: {
      type: String,
      enum: Object.values(OTP_PURPOSES),
      required: true,
    },
    codeHash: {
      type: String,
      required: true,
    },
    attempts: {
      type: Number,
      default: 0,
    },
    expiresAt: {
      type: Date,
      required: true,
    },
    consumedAt: {
      type: Date,
      default: null,
    },
  },
  {
    timestamps: true,
  }
);

otpSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 });
otpSchema.index({ mobile: 1, purpose: 1, createdAt: -1 });

const Otp = mongoose.model('Otp', otpSchema);

module.exports = {
  Otp,
  OTP_PURPOSES,
};
