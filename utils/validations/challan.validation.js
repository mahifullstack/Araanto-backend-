const mongoose = require('mongoose');
const { z } = require('zod');
const {
  CHALLAN_STATUS_VALUES,
  CHALLAN_TRANSACTION_TYPES,
  CHALLAN_UNITS,
} = require('../../models/Challan');
const { getIstDayBounds } = require('../dates');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const WHOLE_NUMBER_UNITS = new Set(['NOS', 'PCS', 'SET']);

const challanItemSchema = z
  .object({
    itemName: z.string().trim().min(1).max(200).refine(rejectHtml, 'HTML tags are not allowed'),
    description: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    productId: objectIdString.optional(),
    quantity: z
      .number({ required_error: 'quantity is required' })
      .positive('quantity must be greater than 0')
      .refine((v) => Math.round(v * 1000) === v * 1000, 'quantity allows at most 3 decimals'),
    unit: z.enum(CHALLAN_UNITS).default('NOS'),
    serialNumbers: z.array(z.string().trim().min(1).max(100)).max(100).optional(),
    remarks: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .superRefine((item, ctx) => {
    if (WHOLE_NUMBER_UNITS.has(item.unit) && !Number.isInteger(item.quantity)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['quantity'],
        message: `quantity must be a whole number for unit ${item.unit}`,
      });
    }
    if (Array.isArray(item.serialNumbers) && item.serialNumbers.length > 0) {
      if (item.serialNumbers.length > item.quantity) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serialNumbers'],
          message: 'serialNumbers count cannot exceed quantity',
        });
      }
      const unique = new Set(item.serialNumbers.map((s) => s.toUpperCase()));
      if (unique.size !== item.serialNumbers.length) {
        ctx.addIssue({
          code: z.ZodIssueCode.custom,
          path: ['serialNumbers'],
          message: 'Duplicate serialNumbers are not allowed in an item',
        });
      }
    }
  });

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

const linksSchema = z
  .object({
    saleId: objectIdString.optional(),
    complaintId: objectIdString.optional(),
    assetId: objectIdString.optional(),
  })
  .strict();

const notFutureDateIst = (val) => {
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return false;
  const { endOfDay } = getIstDayBounds(new Date());
  return dt.getTime() <= endOfDay.getTime();
};

const createChallanSchema = z
  .object({
    transactionType: z.enum(CHALLAN_TRANSACTION_TYPES),
    challanDate: z
      .string()
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid challanDate')
      .refine(notFutureDateIst, 'challanDate cannot be in the future (IST)'),
    customerId: objectIdString,
    deliveryAddress: deliveryAddressSchema.optional(),
    links: linksSchema.optional(),
    referenceNo: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    items: z.array(challanItemSchema).min(1).max(100),
    remarks: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const updateChallanSchema = z
  .object({
    transactionType: z.enum(CHALLAN_TRANSACTION_TYPES).optional(),
    challanDate: z
      .string()
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid challanDate')
      .refine(notFutureDateIst, 'challanDate cannot be in the future (IST)')
      .optional(),
    deliveryAddress: deliveryAddressSchema.optional(),
    links: linksSchema.optional(),
    referenceNo: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    items: z.array(challanItemSchema).min(1).max(100).optional(),
    remarks: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const cancelChallanSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const releaseChallanSchema = z
  .object({
    releasedToCustomer: z.boolean(),
  })
  .strict();

const listChallansQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    status: z.enum(CHALLAN_STATUS_VALUES).optional(),
    transactionType: z.enum(CHALLAN_TRANSACTION_TYPES).optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    sort: z.enum(['challanDate', '-challanDate']).default('-challanDate'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createChallanSchema,
  updateChallanSchema,
  cancelChallanSchema,
  releaseChallanSchema,
  listChallansQuerySchema,
};
