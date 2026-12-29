const mongoose = require('mongoose');
const { z } = require('zod');
const { DISPATCH_STATUS_VALUES, DISPATCH_MODES } = require('../../models/Dispatch');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const dispatchItemInputSchema = z
  .object({
    challanItemId: objectIdString,
    quantity: z
      .number({ required_error: 'quantity is required' })
      .positive('quantity must be greater than 0')
      .refine((v) => Math.round(v * 1000) === v * 1000, 'quantity allows at most 3 decimals'),
    serialNumbers: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
  })
  .strict();

const deliveryAddressSchema = z
  .object({
    addressText: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    state: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    pincode: z.string().trim().max(10).optional(),
    contactName: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    contactMobile: z.string().trim().max(20).optional(),
  })
  .strict();

function validateNoDuplicateItems(items, ctx) {
  if (!Array.isArray(items)) return;
  const seen = new Set();
  for (const item of items) {
    if (seen.has(item.challanItemId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['items'],
        message: `Duplicate challanItemId: ${item.challanItemId}`,
      });
      return;
    }
    seen.add(item.challanItemId);
  }
}

const createDispatchSchema = z
  .object({
    challanId: objectIdString,
    items: z.array(dispatchItemInputSchema).min(1).max(100),
    mode: z.enum(DISPATCH_MODES),
    deliveryAddress: deliveryAddressSchema.optional(),
    courierName: z.string().trim().max(120).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    trackingNo: z.string().trim().max(120).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    vehicleNo: z.string().trim().max(40).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    driverName: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    driverMobile: z.string().trim().max(20).optional(),
    deliveryPersonId: objectIdString.optional(),
    plannedDate: z.string().datetime().optional(),
    expectedDeliveryDate: z.string().datetime().optional(),
    remarks: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    validateNoDuplicateItems(d.items, ctx);
    if (d.mode === 'COURIER' && (!d.courierName || d.courierName.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['courierName'],
        message: 'courierName is required for COURIER mode',
      });
    }
    if ((d.mode === 'OWN_VEHICLE' || d.mode === 'TRANSPORT') && (!d.vehicleNo || d.vehicleNo.trim().length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['vehicleNo'],
        message: 'vehicleNo is required for OWN_VEHICLE and TRANSPORT modes',
      });
    }
    if (d.mode === 'ENGINEER' && !d.deliveryPersonId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['deliveryPersonId'],
        message: 'deliveryPersonId is required for ENGINEER mode',
      });
    }
  });

const updateDispatchSchema = z
  .object({
    items: z.array(dispatchItemInputSchema).min(1).max(100).optional(),
    mode: z.enum(DISPATCH_MODES).optional(),
    deliveryAddress: deliveryAddressSchema.optional(),
    courierName: z.string().trim().max(120).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    trackingNo: z.string().trim().max(120).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    vehicleNo: z.string().trim().max(40).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    driverName: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    driverMobile: z.string().trim().max(20).optional(),
    deliveryPersonId: objectIdString.optional(),
    plannedDate: z.string().datetime().optional(),
    expectedDeliveryDate: z.string().datetime().optional(),
    remarks: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const deliverDispatchSchema = z
  .object({
    receivedByName: z
      .string({ required_error: 'receivedByName is required' })
      .trim()
      .min(2)
      .max(100)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    receivedByMobile: z.string().trim().max(20).optional(),
  })
  .strict();

const reasonSchema = z
  .object({
    reason: z
      .string({ required_error: 'reason is required' })
      .trim()
      .min(3)
      .max(500)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const listDispatchesQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    challanId: objectIdString.optional(),
    status: z.enum(DISPATCH_STATUS_VALUES).optional(),
    mode: z.enum(DISPATCH_MODES).optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    sort: z.enum(['createdAt', '-createdAt']).default('-createdAt'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createDispatchSchema,
  updateDispatchSchema,
  deliverDispatchSchema,
  reasonSchema,
  listDispatchesQuerySchema,
};
