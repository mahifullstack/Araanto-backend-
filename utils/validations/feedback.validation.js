const mongoose = require('mongoose');
const { z } = require('zod');
const { rejectHtml } = require('../text');

const ALLOWED_REVIEW_HOSTS = new Set([
  'g.page',
  'google.com',
  'www.google.com',
  'maps.app.goo.gl',
  'search.google.com',
]);

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const submitFeedbackSchema = z
  .object({
    rating: z
      .number({ required_error: 'Rating is required' })
      .int('Rating must be an integer')
      .min(1, 'Rating must be between 1 and 5')
      .max(5, 'Rating must be between 1 and 5'),
    remarks: z
      .string()
      .trim()
      .max(1000, 'Remarks must be at most 1000 characters')
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
  })
  .strict();

const listFeedbackQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    engineerId: objectIdString.optional(),
    categoryId: objectIdString.optional(),
    rating: z.coerce.number().int().min(1).max(5).optional(),
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD').optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const feedbackSummaryQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD').optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD').optional(),
  })
  .strict();

const googleReviewUrlSchema = z
  .object({
    url: z
      .string({ required_error: 'url is required' })
      .trim()
      .url('Must be a valid URL')
      .refine((val) => {
        try {
          const parsed = new URL(val);
          return parsed.protocol === 'https:' && ALLOWED_REVIEW_HOSTS.has(parsed.hostname.toLowerCase());
        } catch (_err) {
          return false;
        }
      }, 'URL must use https and a valid Google Review host (g.page, google.com, www.google.com, maps.app.goo.gl, search.google.com)'),
  })
  .strict();

module.exports = {
  ALLOWED_REVIEW_HOSTS,
  submitFeedbackSchema,
  listFeedbackQuerySchema,
  feedbackSummaryQuerySchema,
  googleReviewUrlSchema,
};
