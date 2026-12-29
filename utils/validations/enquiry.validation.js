const mongoose = require('mongoose');
const { z } = require('zod');
const { ENQUIRY_STATUS_VALUES } = require('../../models/ProductEnquiry');
const { mobileSchema, emailSchema } = require('./auth.validation');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const createEnquirySchema = z
  .object({
    productId: objectIdString.optional(),
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2)
      .max(100)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    mobile: mobileSchema,
    email: emailSchema.optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    message: z
      .string()
      .trim()
      .max(2000)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    quantity: z.coerce.number().int().min(1).max(1000).default(1),
    website: z.string().max(200).optional(), // honeypot
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.productId && (!data.message || data.message.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['message'],
        message: 'Message is required when no productId is provided',
      });
    }
  });

const listEnquiriesQuerySchema = z
  .object({
    status: z.enum(ENQUIRY_STATUS_VALUES).optional(),
    assignedTo: objectIdString.optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const assignEnquirySchema = z
  .object({
    assignedTo: objectIdString,
  })
  .strict();

const updateEnquiryStatusSchema = z
  .object({
    status: z.enum(ENQUIRY_STATUS_VALUES),
    note: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

module.exports = {
  createEnquirySchema,
  listEnquiriesQuerySchema,
  assignEnquirySchema,
  updateEnquiryStatusSchema,
};
