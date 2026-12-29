const mongoose = require('mongoose');
const { z } = require('zod');
const { COMPLAINT_STATUS_VALUES, COMPLAINT_PRIORITY_VALUES } = require('../../models/Complaint');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const agingQuerySchema = z
  .object({
    ageFrom: z.coerce.number().int().min(0).optional(),
    ageTo: z.coerce.number().int().min(0).optional(),
    agePreset: z.string().trim().max(20).optional(),
    ageState: z.enum(['open', 'resolved']).default('open'),
    sort: z.enum(['oldest', 'newest']).default('oldest'),
    status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
    priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
    taskType: z.enum(['COMPLAINT', 'WORK']).optional(),
    categoryId: objectIdString.optional(),
    engineerId: objectIdString.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.ageFrom !== undefined && d.ageTo !== undefined && d.ageTo < d.ageFrom) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ageTo'],
        message: 'ageTo must be greater than or equal to ageFrom',
      });
    }
  });

const agingSummaryQuerySchema = z
  .object({
    ageState: z.enum(['open', 'resolved']).default('open'),
    priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
    taskType: z.enum(['COMPLAINT', 'WORK']).optional(),
    categoryId: objectIdString.optional(),
  })
  .strict();

const timeReportQuerySchema = z
  .object({
    from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'from must be YYYY-MM-DD').optional(),
    to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'to must be YYYY-MM-DD').optional(),
    engineerId: objectIdString.optional(),
    categoryId: objectIdString.optional(),
  })
  .strict();

module.exports = {
  agingQuerySchema,
  agingSummaryQuerySchema,
  timeReportQuerySchema,
};
