const { z } = require('zod');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');
const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const locationSchema = z
  .object({
    lat: z.number().min(-90).max(90).optional().nullable(),
    lng: z.number().min(-180).max(180).optional().nullable(),
    accuracyMeters: z.number().min(0).max(50000).optional().nullable(),
    isMocked: z.boolean().optional().default(false),
    addressText: z.string().trim().max(300).optional().default(''),
    capturedAt: z.string().datetime().optional().nullable(),
  })
  .strict()
  .superRefine((loc, ctx) => {
    const hasLat = loc.lat !== undefined && loc.lat !== null;
    const hasLng = loc.lng !== undefined && loc.lng !== null;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both lat and lng must be provided together',
        path: ['lat'],
      });
    }
  });

const clockPunchSchema = z
  .object({
    location: locationSchema.optional(),
    note: z.string().trim().max(500).optional().default(''),
    clientRequestId: z.string().trim().min(1).max(100).optional(),
  })
  .strict();

const approvalDecisionSchema = z
  .object({
    punch: z.enum(['IN', 'OUT']),
    decision: z.enum(['APPROVED', 'REJECTED']),
    remarks: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const createRegularisationSchema = z
  .object({
    workDate: dateKeyString,
    sessionId: objectIdString.optional().nullable(),
    type: z.enum(['MISSED_CLOCK_IN', 'MISSED_CLOCK_OUT', 'WRONG_TIME']),
    requestedClockInAt: z.string().datetime().optional().nullable(),
    requestedClockOutAt: z.string().datetime().optional().nullable(),
    reason: z.string().trim().min(5).max(500),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === 'MISSED_CLOCK_OUT') {
      if (!data.sessionId) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'sessionId is required for MISSED_CLOCK_OUT',
          path: ['sessionId'],
        });
      }
      if (!data.requestedClockOutAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'requestedClockOutAt is required for MISSED_CLOCK_OUT',
          path: ['requestedClockOutAt'],
        });
      }
    }
    if (data.type === 'MISSED_CLOCK_IN' || data.type === 'WRONG_TIME') {
      if (!data.requestedClockInAt) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          message: 'requestedClockInAt is required',
          path: ['requestedClockInAt'],
        });
      }
    }
  });

const decideRegularisationSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    remarks: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const createOfficeLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    address: z.string().trim().max(300).optional().default(''),
    lat: z.number().min(-90).max(90),
    lng: z.number().min(-180).max(180),
    radiusMeters: z.number().min(50).max(2000).optional().default(150),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

const updateOfficeLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    address: z.string().trim().max(300).optional(),
    lat: z.number().min(-90).max(90).optional(),
    lng: z.number().min(-180).max(180).optional(),
    radiusMeters: z.number().min(50).max(2000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasLat = data.lat !== undefined;
    const hasLng = data.lng !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both lat and lng must be provided together',
        path: ['lat'],
      });
    }
  });

module.exports = {
  locationSchema,
  clockPunchSchema,
  approvalDecisionSchema,
  createRegularisationSchema,
  decideRegularisationSchema,
  createOfficeLocationSchema,
  updateOfficeLocationSchema,
};
