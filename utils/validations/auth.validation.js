const { z } = require('zod');
const { env } = require('../../config/env');
const { normalizeMobile } = require('../mobile');

const PASSWORD_REGEX = /^(?=.*[A-Za-z])(?=.*\d).{8,64}$/;
const LOGIN_ID_REGEX = /^(?!cus-)[a-z0-9._-]{4,30}$/;
const OTP_REGEX = new RegExp(`^\\d{${env.OTP_LENGTH}}$`);

const mobileSchema = z
  .string({ required_error: 'Mobile number is required' })
  .trim()
  .transform((val, ctx) => {
    const normalized = normalizeMobile(val);
    if (!normalized) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Invalid Indian mobile number',
      });
      return z.NEVER;
    }
    return normalized;
  });

const emailSchema = z
  .string({ required_error: 'Email address is required' })
  .trim()
  .toLowerCase()
  .email('Invalid email address')
  .max(254, 'Email address is too long');

const passwordSchema = z
  .string({ required_error: 'Password is required' })
  .min(8, 'Password must be at least 8 characters')
  .max(64, 'Password must be at most 64 characters')
  .regex(PASSWORD_REGEX, 'Password must contain at least one letter and one number');

const loginIdSchema = z
  .string({ required_error: 'Login ID is required' })
  .trim()
  .toLowerCase()
  .regex(
    LOGIN_ID_REGEX,
    'Login ID must be 4-30 characters (a-z, 0-9, ., _, -) and must not start with "cus-"'
  );

const otpSchema = z
  .string({ required_error: 'OTP is required' })
  .trim()
  .regex(OTP_REGEX, `OTP must be exactly ${env.OTP_LENGTH} digits`);

const loginSchema = z
  .object({
    identifier: z.string({ required_error: 'Identifier is required' }).trim().min(1).max(100),
    password: z.string({ required_error: 'Password is required' }).min(1).max(128),
  })
  .strict();

const otpRequestSchema = z
  .object({
    mobile: mobileSchema,
  })
  .strict();

const otpVerifySchema = z
  .object({
    mobile: mobileSchema,
    otp: otpSchema,
  })
  .strict();

const customer2faVerifySchema = z
  .object({
    challengeToken: z.string({ required_error: 'Challenge token is required' }).trim().min(1),
    otp: otpSchema,
  })
  .strict();

const registerRequestOtpSchema = z
  .object({
    mobile: mobileSchema,
    email: emailSchema.optional(),
  })
  .strict();

const registerVerifySchema = z
  .object({
    mobile: mobileSchema,
    email: emailSchema,
    otp: otpSchema,
    name: z.string({ required_error: 'Name is required' }).trim().min(2).max(100),
    password: passwordSchema,
  })
  .strict();

const forgotPasswordResetSchema = z
  .object({
    mobile: mobileSchema,
    otp: otpSchema,
    newPassword: passwordSchema,
  })
  .strict();

const changePasswordSchema = z
  .object({
    currentPassword: z.string({ required_error: 'Current password is required' }).min(1).max(128),
    newPassword: passwordSchema,
  })
  .strict();

const refreshSchema = z
  .object({
    refreshToken: z.string().trim().min(1).optional(),
  })
  .strict();

module.exports = {
  mobileSchema,
  emailSchema,
  passwordSchema,
  loginIdSchema,
  otpSchema,
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  customer2faVerifySchema,
  registerRequestOtpSchema,
  registerVerifySchema,
  forgotPasswordResetSchema,
  changePasswordSchema,
  refreshSchema,
};
