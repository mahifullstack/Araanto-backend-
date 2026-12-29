const { z } = require('zod');
const { LOCATION_SOURCES } = require('../../models/CustomerLocation');
const { rejectHtml } = require('../text');

const pincodeSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{6}$/.test(v), 'Pincode must be exactly 6 digits')
  .optional();

function validateCoordinates(data, ctx) {
  const hasLat = data.latitude !== undefined && data.latitude !== null;
  const hasLng = data.longitude !== undefined && data.longitude !== null;

  if (hasLat !== hasLng) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['latitude'],
      message: 'Both latitude and longitude must be provided together',
    });
    return;
  }

  if (hasLat && hasLng && data.latitude === 0 && data.longitude === 0) {
    ctx.addIssue({
      code: z.ZodIssueCode.custom,
      path: ['latitude'],
      message: 'Coordinates (0, 0) are invalid',
    });
  }
}

const createLocationSchema = z
  .object({
    label: z.string().trim().max(40).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    addressText: z
      .string()
      .trim()
      .max(500)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    landmark: z
      .string()
      .trim()
      .max(150)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    area: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    state: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    pincode: pincodeSchema,
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    accuracy: z.coerce.number().min(0).optional(),
    source: z.enum(Object.values(LOCATION_SOURCES)).optional(),
    isDefault: z.boolean().optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    validateCoordinates(data, ctx);
    const hasCoords = data.latitude !== undefined && data.longitude !== undefined;
    const hasAddress = Boolean(data.addressText && data.addressText.trim().length > 0);
    if (!hasCoords && !hasAddress) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['addressText'],
        message: 'Either addressText or coordinates (latitude, longitude) is required',
      });
    }
  });

const updateLocationSchema = z
  .object({
    label: z.string().trim().max(40).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    addressText: z
      .string()
      .trim()
      .max(500)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    landmark: z
      .string()
      .trim()
      .max(150)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    area: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    state: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    pincode: pincodeSchema,
    latitude: z.coerce.number().min(-90).max(90).nullable().optional(),
    longitude: z.coerce.number().min(-180).max(180).nullable().optional(),
    accuracy: z.coerce.number().min(0).nullable().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  })
  .superRefine(validateCoordinates);

module.exports = {
  createLocationSchema,
  updateLocationSchema,
};
