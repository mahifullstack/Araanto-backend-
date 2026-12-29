const dotenv = require('dotenv');
const { z } = require('zod');

dotenv.config({ quiet: true });

const EXAMPLE_JWT_SECRET = 'change-me-min-32-characters-long-000';
const EXAMPLE_OTP_SECRET = 'change-me-another-32-characters-long';

const booleanString = z
  .enum(['true', 'false'])
  .default('false')
  .transform((val) => val === 'true');

const booleanStringDefaultTrue = z
  .enum(['true', 'false'])
  .default('true')
  .transform((val) => val === 'true');

const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(5000),
    MONGO_URI: z.string().min(1, 'MONGO_URI is required'),
    CLIENT_URLS: z.string().optional().default('*'),
    JWT_ACCESS_SECRET: z.string().min(16, 'JWT_ACCESS_SECRET must be at least 16 characters'),
    JWT_ACCESS_EXPIRES: z.string().min(1).default('15m'),
    REFRESH_TOKEN_DAYS: z.coerce.number().int().min(1).max(365).default(7),
    REFRESH_TOKEN_DAYS_MOBILE: z.coerce.number().int().min(1).max(365).default(30),
    COOKIE_SAMESITE: z.enum(['strict', 'lax', 'none']).default('strict'),
    BCRYPT_ROUNDS: z.coerce.number().int().min(4).max(15).default(12),
    OTP_SECRET: z.string().min(16, 'OTP_SECRET must be at least 16 characters'),
    OTP_LENGTH: z.coerce.number().int().min(4).max(8).default(6),
    OTP_EXPIRY_MINUTES: z.coerce.number().int().min(1).max(60).default(5),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(20).default(5),
    OTP_RESEND_COOLDOWN_SECONDS: z.coerce.number().int().min(0).max(600).default(60),
    OTP_MAX_PER_HOUR: z.coerce.number().int().min(1).max(50).default(5),
    LOGIN_MAX_FAILED: z.coerce.number().int().min(1).max(20).default(5),
    LOGIN_LOCK_MINUTES: z.coerce.number().int().min(1).max(1440).default(15),
    CUSTOMER_LOGIN_OTP_REQUIRED: booleanString,
    SMS_PROVIDER: z.enum(['console', 'whatsapp']).default('console'),
    WA_OTP_BASE_URL: z.string().trim().optional().default(''),
    WA_OTP_APP_SLUG: z.string().trim().optional().default('araanto'),
    WA_OTP_API_KEY: z.string().trim().optional().default(''),
    SUPER_ADMIN_LOGIN_ID: z.string().optional().default(''),
    SUPER_ADMIN_NAME: z.string().optional().default(''),
    SUPER_ADMIN_MOBILE: z.string().optional().default(''),
    SUPER_ADMIN_PASSWORD: z.string().optional().default(''),
    PUBLIC_BASE_URL: z.string().trim().default('http://localhost:5000'),
    PRODUCT_IMAGE_MAX_MB: z.coerce.number().int().min(1).max(25).default(5),
    PRODUCT_MAX_IMAGES: z.coerce.number().int().min(1).max(30).default(8),
    ENQUIRY_MAX_PER_HOUR: z.coerce.number().int().min(1).max(100).default(5),
    ENQUIRY_DUPLICATE_WINDOW_MINUTES: z.coerce.number().int().min(1).max(1440).default(10),
    COMPLAINT_MAX_PHOTOS: z.coerce.number().int().min(1).max(20).default(5),
    COMPLAINT_MAX_AUDIOS: z.coerce.number().int().min(1).max(10).default(2),
    COMPLAINT_MAX_VIDEOS: z.coerce.number().int().min(1).max(5).default(1),
    PHOTO_MAX_MB: z.coerce.number().int().min(1).max(50).default(8),
    AUDIO_MAX_MB: z.coerce.number().int().min(1).max(100).default(10),
    VIDEO_MAX_MB: z.coerce.number().int().min(1).max(250).default(50),
    MEDIA_URL_SECRET: z
      .string()
      .min(16, 'MEDIA_URL_SECRET must be at least 16 characters')
      .default('dev-media-secret-min-32-chars-0000'),
    MEDIA_URL_EXPIRY_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    COMPLAINT_MAX_PER_DAY: z.coerce.number().int().min(1).max(100).default(10),
    MAX_SAVED_LOCATIONS: z.coerce.number().int().min(1).max(100).default(20),
    LOCATION_DUPLICATE_METERS: z.coerce.number().min(1).max(1000).default(30),
    APP_TIMEZONE: z.string().default('Asia/Kolkata'),
    NEW_TASK_HOURS: z.coerce.number().int().min(1).max(168).default(24),
    REMINDERS_ENABLED: booleanString,
    REMINDER_MIN_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(5),
    QUIET_HOURS_START: z.string().regex(/^\d{2}:\d{2}$/).default('21:00'),
    QUIET_HOURS_END: z.string().regex(/^\d{2}:\d{2}$/).default('08:00'),
    WORK_HOURS_START: z.string().regex(/^\d{2}:\d{2}$/).default('09:00'),
    WORK_HOURS_END: z.string().regex(/^\d{2}:\d{2}$/).default('19:00'),
    IDLE_ENGINEER_MINUTES: z.coerce.number().int().min(15).max(1440).default(120),
    ENABLE_ENGINEER_ACCEPT: booleanString,
    AGE_FILTER_PRESETS: z.string().default('0-1,1-5,6-10,11-30,31+'),
    CUSTOMER_CLOSE_ENABLED: booleanStringDefaultTrue,
    CUSTOMER_REOPEN_ENABLED: booleanString,
    REOPEN_WINDOW_DAYS: z.coerce.number().int().min(1).max(365).default(7),
    ASSET_MAX_FILES: z.coerce.number().int().min(1).max(50).default(10),
    ASSET_FILE_MAX_MB: z.coerce.number().int().min(1).max(50).default(8),
    CHALLAN_PREFIX: z.string().trim().min(1).max(10).default('CH'),
    COMPANY_NAME: z.string().trim().default('Araanto International'),
    COMPANY_ADDRESS: z.string().trim().optional().default(''),
    COMPANY_PHONE: z.string().trim().optional().default(''),
    CHALLAN_FILE_MAX_MB: z.coerce.number().int().min(1).max(50).default(8),
    DISPATCH_PREFIX: z.string().trim().min(1).max(10).default('DSP'),
    DISPATCH_FILE_MAX_MB: z.coerce.number().int().min(1).max(50).default(8),
    REPAIR_PREFIX: z.string().trim().min(1).max(10).default('REP'),
    REPAIR_MAX_PHOTOS: z.coerce.number().int().min(1).max(50).default(10),
    REPAIR_PHOTO_MAX_MB: z.coerce.number().int().min(1).max(50).default(8),
    REPAIR_PENDING_DAYS: z.coerce.number().int().min(1).max(90).default(3),
    ENGINEER_CHALLAN_PREFIX: z.string().trim().min(1).max(10).default('ECH'),
    ALLOW_NEGATIVE_STOCK: booleanString,
    ITEM_FILE_MAX_MB: z.coerce.number().int().min(1).max(25).default(5),
    DOCUMENT_MAX_MB: z.coerce.number().int().min(1).max(50).default(10),
    DOCUMENT_MAX_PER_UPLOAD: z.coerce.number().int().min(1).max(20).default(5),
    INVOICE_PREFIX_PAKKA: z.string().trim().min(1).max(10).default('INV'),
    INVOICE_PREFIX_KACHA: z.string().trim().min(1).max(10).default('KB'),
    RECEIPT_PREFIX: z.string().trim().min(1).max(10).default('RCT'),
    FINANCE_FILE_MAX_MB: z.coerce.number().int().min(1).max(50).default(10),
    BILLING_ADAPTER: z.enum(['file', 'mock']).default('file'),
    BILLING_SYNC_DIRECTION: z.enum(['PULL', 'PUSH', 'BOTH']).default('PULL'),
    BILLING_SYNC_ENABLED: booleanString,
    BILLING_SYNC_INTERVAL_MINUTES: z.coerce.number().int().min(1).max(1440).default(30),
    BILLING_IMPORT_MAX_MB: z.coerce.number().int().min(1).max(50).default(10),
    BILLING_IMPORT_MAX_ROWS: z.coerce.number().int().min(1).max(50000).default(5000),
    LOCATION_TRACKING_ENABLED: booleanStringDefaultTrue,
    LOCATION_INTERVAL_SECONDS: z.coerce.number().int().min(30).max(3600).default(300),
    LOCATION_STALE_MINUTES: z.coerce.number().int().min(1).max(120).default(15),
    LOCATION_RETENTION_DAYS: z.coerce.number().int().min(1).max(365).default(30),
    LOCATION_MAX_BATCH: z.coerce.number().int().min(1).max(500).default(100),
    DUTY_MAX_HOURS: z.coerce.number().int().min(1).max(24).default(14),
    CONSENT_VERSION: z.coerce.number().int().min(1).default(1),
  })
  .superRefine((data, ctx) => {
    const clientUrls = (data.CLIENT_URLS || '*')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean);

    if (clientUrls.length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['CLIENT_URLS'],
        message: 'CLIENT_URLS must include at least one valid origin',
      });
    }

    if (data.SMS_PROVIDER === 'whatsapp') {
      if (!data.WA_OTP_BASE_URL || !/^https?:\/\//i.test(data.WA_OTP_BASE_URL)) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['WA_OTP_BASE_URL'],
          message: 'WA_OTP_BASE_URL must be a valid http(s) URL when SMS_PROVIDER=whatsapp',
        });
      }
      if (!data.WA_OTP_APP_SLUG) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['WA_OTP_APP_SLUG'],
          message: 'WA_OTP_APP_SLUG is required when SMS_PROVIDER=whatsapp',
        });
      }
      if (!data.WA_OTP_API_KEY) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['WA_OTP_API_KEY'],
          message: 'WA_OTP_API_KEY is required when SMS_PROVIDER=whatsapp',
        });
      }
    }

    if (data.NODE_ENV === 'production') {
      if (data.JWT_ACCESS_SECRET.length < 32 || data.JWT_ACCESS_SECRET === EXAMPLE_JWT_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['JWT_ACCESS_SECRET'],
          message: 'In production, JWT_ACCESS_SECRET must be >= 32 chars and not the example value',
        });
      }

      if (data.OTP_SECRET.length < 32 || data.OTP_SECRET === EXAMPLE_OTP_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['OTP_SECRET'],
          message: 'In production, OTP_SECRET must be >= 32 chars and not the example value',
        });
      }

      if (data.MEDIA_URL_SECRET.length < 32 || data.MEDIA_URL_SECRET === EXAMPLE_OTP_SECRET) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['MEDIA_URL_SECRET'],
          message: 'In production, MEDIA_URL_SECRET must be >= 32 chars and not the example value',
        });
      }

      if (data.SMS_PROVIDER === 'console') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['SMS_PROVIDER'],
          message: 'In production, SMS_PROVIDER cannot be "console"',
        });
      }

      if (data.BILLING_ADAPTER === 'mock') {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['BILLING_ADAPTER'],
          message: 'In production, BILLING_ADAPTER cannot be "mock"',
        });
      }
    }
  });

/**
 * Validates raw environment variables and returns a deeply frozen config object.
 * Throws an Error with details if validation fails.
 */
function validateEnv(rawEnv = process.env) {
  const parsed = envSchema.safeParse(rawEnv);

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((i) => `${i.path.join('.') || 'env'}: ${i.message}`)
      .join('; ');
    throw new Error(`Invalid environment configuration: ${issues}`);
  }

  const clientUrls = Object.freeze(
    (parsed.data.CLIENT_URLS || '*')
      .split(',')
      .map((u) => u.trim())
      .filter(Boolean)
  );

  return Object.freeze({
    ...parsed.data,
    clientUrls,
  });
}

const env = validateEnv(process.env);

module.exports = {
  env,
  validateEnv,
};
