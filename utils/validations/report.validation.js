const { z } = require('zod');

const dateKey = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const objectId = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const reportQuerySchema = z
  .object({
    from: dateKey.optional(),
    to: dateKey.optional(),
    employeeId: objectId.optional(),
    customerId: objectId.optional(),
    categoryId: objectId.optional(),
    area: z.string().trim().max(100).optional(),
    godownId: objectId.optional(),
    status: z.string().trim().max(50).optional(),
    includeCancelled: z.enum(['true', 'false']).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(200).optional(),
  })
  .strict();

const reportExportQuerySchema = z
  .object({
    format: z.enum(['csv', 'xlsx']).optional().default('csv'),
    from: dateKey.optional(),
    to: dateKey.optional(),
    employeeId: objectId.optional(),
    customerId: objectId.optional(),
    categoryId: objectId.optional(),
    area: z.string().trim().max(100).optional(),
    godownId: objectId.optional(),
    status: z.string().trim().max(50).optional(),
    includeCancelled: z.enum(['true', 'false']).optional(),
  })
  .strict();

module.exports = { reportQuerySchema, reportExportQuerySchema };
