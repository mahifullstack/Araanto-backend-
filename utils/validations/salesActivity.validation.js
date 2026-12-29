const mongoose = require('mongoose');
const { z } = require('zod');
const { SALES_ACTIVITY_TYPE_VALUES } = require('../../models/SalesActivity');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const createSalesActivitySchema = z
  .object({
    customerId: objectIdString.optional(),
    enquiryId: objectIdString.optional(),
    saleId: objectIdString.optional(),
    type: z.enum(SALES_ACTIVITY_TYPE_VALUES),
    notes: z
      .string({ required_error: 'Notes are required' })
      .trim()
      .min(1)
      .max(2000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    activityAt: z.coerce.date().optional(),
    nextFollowUpAt: z.coerce.date().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.customerId && !data.enquiryId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'At least one of customerId or enquiryId is required',
      });
    }
    if (data.nextFollowUpAt && data.activityAt && data.nextFollowUpAt <= data.activityAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['nextFollowUpAt'],
        message: 'nextFollowUpAt must be after activityAt',
      });
    }
  });

const updateSalesActivitySchema = z
  .object({
    type: z.enum(SALES_ACTIVITY_TYPE_VALUES).optional(),
    notes: z.string().trim().min(1).max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    activityAt: z.coerce.date().optional(),
    nextFollowUpAt: z.coerce.date().nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const listSalesActivitiesQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    enquiryId: objectIdString.optional(),
    type: z.enum(SALES_ACTIVITY_TYPE_VALUES).optional(),
    salesPersonId: objectIdString.optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const followUpsQuerySchema = z
  .object({
    due: z.enum(['today', 'overdue', 'upcoming']).default('today'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createSalesActivitySchema,
  updateSalesActivitySchema,
  listSalesActivitiesQuerySchema,
  followUpsQuerySchema,
};
