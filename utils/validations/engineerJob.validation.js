const { z } = require('zod');
const { COMPLAINT_STATUS_VALUES } = require('../../models/Complaint');
const { rejectHtml } = require('../text');

const listEngineerJobsQuerySchema = z
  .object({
    status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const addServiceUpdateSchema = z
  .object({
    note: z.string({ required_error: 'Note is required' }).trim().min(1).max(1000).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const completeJobSchema = z
  .object({
    workSummary: z
      .string({ required_error: 'workSummary is required' })
      .trim()
      .min(10)
      .max(3000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    actualMinutes: z.coerce.number().int().min(1).max(10000),
  })
  .strict();

const reassignmentRequestSchema = z
  .object({
    reason: z
      .string({ required_error: 'Reason is required' })
      .trim()
      .min(5)
      .max(500)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

module.exports = {
  listEngineerJobsQuerySchema,
  addServiceUpdateSchema,
  completeJobSchema,
  reassignmentRequestSchema,
};
