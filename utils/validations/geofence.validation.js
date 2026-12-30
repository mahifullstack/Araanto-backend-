const { z } = require('zod');
const { GEOFENCE_TYPES } = require('../../models/Geofence');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

function assertNotZeroZero(lat, lng, ctx) {
  if (lat === 0 && lng === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      message: 'Coordinates (0, 0) are not allowed',
      path: ['latitude'],
    });
  }
}

const createGeofenceSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    type: z.enum(GEOFENCE_TYPES),
    latitude: z.number().min(-90).max(90),
    longitude: z.number().min(-180).max(180),
    radiusMeters: z.number().min(100).max(20000),
    userId: objectIdString.optional().nullable(),
    customerId: objectIdString.optional().nullable(),
    savedLocationId: objectIdString.optional().nullable(),
    areaCode: z.string().trim().max(80).optional().default(''),
    alertOnEnter: z.boolean().optional().default(false),
    alertRecipientIds: z.array(objectIdString).optional().default([]),
    isActive: z.boolean().optional().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    assertNotZeroZero(data.latitude, data.longitude, ctx);
    if (data.type === 'HOME_BASE' && !data.userId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'userId is required for HOME_BASE geofence',
        path: ['userId'],
      });
    }
  });

const updateGeofenceSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    latitude: z.number().min(-90).max(90).optional(),
    longitude: z.number().min(-180).max(180).optional(),
    radiusMeters: z.number().min(100).max(20000).optional(),
    areaCode: z.string().trim().max(80).optional(),
    alertOnEnter: z.boolean().optional(),
    alertRecipientIds: z.array(objectIdString).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    const hasLat = data.latitude !== undefined;
    const hasLng = data.longitude !== undefined;
    if (hasLat !== hasLng) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Both latitude and longitude must be provided together',
        path: ['latitude'],
      });
    }
    if (hasLat && hasLng) {
      assertNotZeroZero(data.latitude, data.longitude, ctx);
    }
  });

module.exports = {
  createGeofenceSchema,
  updateGeofenceSchema,
};
