const { z } = require('zod');
const { rejectHtml } = require('../text');

const customerCloseSchema = z
  .object({
    remarks: z
      .string()
      .trim()
      .max(1000, 'Remarks must be at most 1000 characters')
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
  })
  .strict();

const adminCloseSchema = z
  .object({
    remarks: z
      .string({ required_error: 'Remarks are required when Admin closes a ticket' })
      .trim()
      .min(1, 'Remarks are required')
      .max(1000, 'Remarks must be at most 1000 characters')
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const reopenSchema = z
  .object({
    reason: z
      .string({ required_error: 'Reason is required to reopen a ticket' })
      .trim()
      .min(5, 'Reason must be at least 5 characters')
      .max(500, 'Reason must be at most 500 characters')
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const closureControlSchema = z
  .object({
    adminClosureRequired: z.boolean({
      required_error: 'adminClosureRequired boolean is required',
    }),
  })
  .strict();

const pendingClosureQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  customerCloseSchema,
  adminCloseSchema,
  reopenSchema,
  closureControlSchema,
  pendingClosureQuerySchema,
};
