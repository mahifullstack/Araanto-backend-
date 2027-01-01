const mongoose = require('mongoose');
const { z } = require('zod');
const {
  COMPLAINT_STATUS_VALUES,
  COMPLAINT_PRIORITY_VALUES,
  LOCATION_TYPES,
} = require('../../models/Complaint');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const pincodeSchema = z
  .string()
  .trim()
  .refine((v) => v === '' || /^\d{6}$/.test(v), 'Pincode must be exactly 6 digits')
  .optional();

const locationInputSchema = z
  .object({
    type: z.enum(Object.values(LOCATION_TYPES)),
    latitude: z.coerce.number().min(-90).max(90).optional(),
    longitude: z.coerce.number().min(-180).max(180).optional(),
    accuracy: z.coerce.number().min(0).optional(),
    addressText: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    landmark: z.string().trim().max(200).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    pincode: pincodeSchema,
    previousComplaintId: objectIdString.optional(),
    savedLocationId: objectIdString.optional(),
    saveLocation: z.boolean().optional(),
    label: z.string().trim().max(40).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.type === LOCATION_TYPES.CURRENT) {
      if (data.latitude === undefined || data.longitude === undefined) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['latitude'],
          message: 'latitude and longitude are required for CURRENT location',
        });
      } else if (data.latitude === 0 && data.longitude === 0) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['latitude'],
          message: 'Coordinates (0, 0) are invalid',
        });
      }
    } else if (data.type === LOCATION_TYPES.MANUAL) {
      if (!data.addressText || data.addressText.trim().length < 3) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['addressText'],
          message: 'addressText is required for MANUAL location',
        });
      }
      if (
        (data.latitude !== undefined) !== (data.longitude !== undefined) ||
        (data.latitude === 0 && data.longitude === 0)
      ) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['latitude'],
          message: 'Provide both valid non-zero latitude and longitude or neither',
        });
      }
    } else if (data.type === LOCATION_TYPES.PREVIOUS) {
      const hasPrev = Boolean(data.previousComplaintId);
      const hasSaved = Boolean(data.savedLocationId);
      if (hasPrev === hasSaved) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['savedLocationId'],
          message: 'Provide exactly one of savedLocationId or previousComplaintId',
        });
      }
    }
  });

const cancelComplaintSchema = z
  .object({
    reason: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const staffCancelComplaintSchema = z
  .object({
    reason: z
      .string({ required_error: 'Cancellation reason is required' })
      .trim()
      .min(2)
      .max(1000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const updatePrioritySchema = z
  .object({
    priority: z.enum(COMPLAINT_PRIORITY_VALUES),
    reason: z
      .string({ required_error: 'Priority change reason is required' })
      .trim()
      .min(2)
      .max(1000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const addNoteSchema = z
  .object({
    note: z
      .string({ required_error: 'Note is required' })
      .trim()
      .min(1)
      .max(2000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const myComplaintsQuerySchema = z
  .object({
    status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const staffComplaintsQuerySchema = z
  .object({
    status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
    priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
    customerId: objectIdString.optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(['queue', '-createdAt']).default('queue'),
  })
  .strict();

const staffUpdateComplaintSchema = z
  .object({
    title: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    description: z.string().trim().max(3000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
    serviceCategoryId: objectIdString.nullable().optional(),
    location: locationInputSchema.optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, {
    message: 'At least one field must be provided for update',
  });

module.exports = {
  locationInputSchema,
  cancelComplaintSchema,
  staffCancelComplaintSchema,
  staffUpdateComplaintSchema,
  updatePrioritySchema,
  addNoteSchema,
  myComplaintsQuerySchema,
  staffComplaintsQuerySchema,
};
