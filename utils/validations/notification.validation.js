const { z } = require('zod');

const ALLOWED_GOOGLE_HOSTS = new Set([
  'g.page',
  'search.google.com',
  'www.google.com',
  'maps.google.com',
  'maps.app.goo.gl',
]);

function isValidGoogleReviewUrl(raw) {
  try {
    const u = new URL(String(raw));
    return u.protocol === 'https:' && ALLOWED_GOOGLE_HOSTS.has(u.hostname.toLowerCase());
  } catch {
    return false;
  }
}

const registerDeviceSchema = z
  .object({
    token: z.string().trim().min(10).max(500),
    platform: z.enum(['ANDROID', 'IOS', 'WEB']),
  })
  .strict();

const removeDeviceSchema = z
  .object({
    token: z.string().trim().min(1).max(500),
  })
  .strict();

const updatePrefsSchema = z
  .object({
    push: z.boolean().optional(),
    sms: z.boolean().optional(),
    whatsapp: z.boolean().optional(),
  })
  .strict();

const updateNotificationSettingsSchema = z
  .object({
    events: z.record(
      z.string(),
      z
        .object({
          inApp: z.boolean().optional(),
          push: z.boolean().optional(),
          sms: z.boolean().optional(),
          whatsapp: z.boolean().optional(),
        })
        .strict()
    ),
  })
  .strict();

const updateReviewSettingsSchema = z
  .object({
    googleReviewUrl: z
      .string()
      .trim()
      .refine(isValidGoogleReviewUrl, 'Must be an https URL on an allowed Google host'),
  })
  .strict();

module.exports = {
  isValidGoogleReviewUrl,
  registerDeviceSchema,
  removeDeviceSchema,
  updatePrefsSchema,
  updateNotificationSettingsSchema,
  updateReviewSettingsSchema,
};
