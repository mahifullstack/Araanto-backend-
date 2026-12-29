const { z } = require('zod');
const { env } = require('../../config/env');
const { PERMISSION_STATUSES } = require('../../models/EmployeeLastLocation');

const consentSchema = z
  .object({
    version: z.number().int().min(1),
    accepted: z.boolean(),
    deviceInfo: z.string().trim().max(255).optional(),
  })
  .strict();

const pointSchema = z
  .object({
    clientPointId: z.string().trim().min(1).max(120),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    accuracy: z.number().min(0).max(100000).optional(),
    speed: z.number().min(0).max(1000).optional(),
    batteryLevel: z.number().min(0).max(100).optional(),
    isMocked: z.boolean().default(false),
    capturedAt: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid capturedAt'),
  })
  .strict()
  .superRefine((p, ctx) => {
    if (p.latitude === 0 && p.longitude === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['latitude'],
        message: 'Coordinates (0, 0) are not allowed',
      });
    }
  });

const pointsBatchSchema = z
  .object({
    points: z.array(pointSchema).min(1).max(env.LOCATION_MAX_BATCH),
  })
  .strict();

const permissionStatusSchema = z
  .object({
    permissionStatus: z.enum(PERMISSION_STATUSES),
  })
  .strict();

const historyQuerySchema = z
  .object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'date must be YYYY-MM-DD').optional(),
  })
  .strict();

const listEmployeeLocationsQuerySchema = z
  .object({
    role: z.enum(['SALES', 'ENGINEER']).optional(),
    status: z.enum(['ON_DUTY_LIVE', 'ON_DUTY_STALE', 'OFF_DUTY', 'NO_CONSENT']).optional(),
    search: z.string().trim().max(100).optional(),
  })
  .strict();

module.exports = {
  consentSchema,
  pointsBatchSchema,
  permissionStatusSchema,
  historyQuerySchema,
  listEmployeeLocationsQuerySchema,
};
