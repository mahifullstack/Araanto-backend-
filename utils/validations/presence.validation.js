const { z } = require('zod');

const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const boardQuerySchema = z
  .object({
    date: dateKeyString.optional(),
    role: z.enum(['SALES', 'ENGINEER']).optional(),
    departmentId: objectIdString.optional(),
    userId: objectIdString.optional(),
    area: z.string().trim().max(120).optional(),
    presence: z
      .enum(['IN_OFFICE', 'ON_FIELD', 'UNKNOWN', 'CLOCKED_OUT', 'NOT_CLOCKED_IN'])
      .optional(),
    search: z.string().trim().max(120).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

const hoursQuerySchema = z
  .object({
    period: z.enum(['day', 'week', 'month']).optional().default('day'),
    date: dateKeyString.optional(),
    role: z.enum(['SALES', 'ENGINEER']).optional(),
    departmentId: objectIdString.optional(),
    userId: objectIdString.optional(),
    area: z.string().trim().max(120).optional(),
  })
  .strict();

module.exports = {
  boardQuerySchema,
  hoursQuerySchema,
};
