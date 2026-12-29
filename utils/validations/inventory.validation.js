const mongoose = require('mongoose');
const { z } = require('zod');
const { ITEM_UNITS } = require('../../models/Item');
const { INWARD_TYPES, OUTWARD_TYPES } = require('../../models/StockMovement');
const { getIstDayBounds } = require('../dates');
const { hasMax3Decimals } = require('../quantity');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const notFutureDateIst = (val) => {
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() <= getIstDayBounds(new Date()).endOfDay.getTime();
};

const qtyPos = z
  .number()
  .positive('quantity must be greater than 0')
  .refine(hasMax3Decimals, 'quantity allows at most 3 decimals');

const checkUniqueItems = (data, ctx) => {
  const lines = Array.isArray(data) ? data : data?.lines || [];
  const seen = new Set();
  for (const l of lines) {
    if (seen.has(l.itemId)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['lines'], message: `Duplicate itemId: ${l.itemId}` });
      return;
    }
    seen.add(l.itemId);
  }
};

const createInvCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed'),
    parentId: objectIdString.nullable().optional(),
  })
  .strict();

const updateInvCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0);

const createGodownSchema = z
  .object({
    name: z.string().trim().min(2).max(100).refine(rejectHtml, 'HTML tags are not allowed'),
    address: z.string().trim().max(500).optional(),
    contactName: z.string().trim().max(100).optional(),
    contactMobile: z.string().trim().max(20).optional(),
  })
  .strict();

const updateGodownSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    address: z.string().trim().max(500).optional(),
    contactName: z.string().trim().max(100).optional(),
    contactMobile: z.string().trim().max(20).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0);

const createSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(120).refine(rejectHtml, 'HTML tags are not allowed'),
    mobile: z.string().trim().max(20).optional(),
    address: z.string().trim().max(500).optional(),
    gstNumber: z.string().trim().max(20).optional(),
  })
  .strict();

const updateSupplierSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    mobile: z.string().trim().max(20).optional(),
    address: z.string().trim().max(500).optional(),
    gstNumber: z.string().trim().max(20).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0);

const createItemSchema = z
  .object({
    itemCode: z.string().trim().min(2).max(40).optional(),
    name: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed'),
    description: z.string().trim().max(1000).optional(),
    categoryId: objectIdString,
    subcategoryId: objectIdString.optional(),
    unit: z.enum(ITEM_UNITS).default('NOS'),
    brand: z.string().trim().max(80).optional(),
    model: z.string().trim().max(80).optional(),
    purchaseRatePaise: z.number().int().min(0).default(0),
    sellingRatePaise: z.number().int().min(0).default(0),
    minLevel: z.number().min(0).default(0),
    preferredSupplierId: objectIdString.optional(),
    productId: objectIdString.optional(),
  })
  .strict();

const updateItemSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    description: z.string().trim().max(1000).optional(),
    categoryId: objectIdString.optional(),
    subcategoryId: objectIdString.nullable().optional(),
    unit: z.enum(ITEM_UNITS).optional(),
    brand: z.string().trim().max(80).optional(),
    model: z.string().trim().max(80).optional(),
    purchaseRatePaise: z.number().int().min(0).optional(),
    sellingRatePaise: z.number().int().min(0).optional(),
    minLevel: z.number().min(0).optional(),
    preferredSupplierId: objectIdString.nullable().optional(),
    productId: objectIdString.nullable().optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0);

const stockLineSchema = z
  .object({
    itemId: objectIdString,
    quantity: qtyPos,
    ratePaise: z.number().int().min(0).optional(),
  })
  .strict();

const openingStockSchema = z
  .object({
    godownId: objectIdString.optional(),
    holderType: z.enum(['GODOWN', 'ENGINEER']).default('GODOWN'),
    holderId: objectIdString.optional(),
    movementDate: z.string().refine(notFutureDateIst, 'movementDate cannot be in the future').optional(),
    lines: z.array(stockLineSchema).min(1).max(200),
    reference: z.string().trim().max(150).optional(),
  })
  .strict()
  .superRefine(checkUniqueItems);

const inwardStockSchema = z
  .object({
    godownId: objectIdString,
    type: z.enum(INWARD_TYPES.filter((t) => t !== 'OPENING')),
    supplierId: objectIdString.optional(),
    movementDate: z.string().refine(notFutureDateIst, 'movementDate cannot be in the future').optional(),
    reference: z.string().trim().max(150).optional(),
    reason: z.string().trim().max(500).optional(),
    lines: z.array(stockLineSchema).min(1).max(200),
  })
  .strict()
  .superRefine((d, ctx) => checkUniqueItems(d.lines, ctx));

const outwardStockSchema = z
  .object({
    godownId: objectIdString,
    type: z.enum(OUTWARD_TYPES),
    engineerId: objectIdString.optional(),
    movementDate: z.string().refine(notFutureDateIst, 'movementDate cannot be in the future').optional(),
    reference: z.string().trim().max(150).optional(),
    reason: z.string().trim().max(500).optional(),
    lines: z.array(stockLineSchema).min(1).max(200),
  })
  .strict()
  .superRefine((d, ctx) => checkUniqueItems(d.lines, ctx));

const transferStockSchema = z
  .object({
    fromGodownId: objectIdString,
    toGodownId: objectIdString,
    movementDate: z.string().refine(notFutureDateIst, 'movementDate cannot be in the future').optional(),
    reference: z.string().trim().max(150).optional(),
    reason: z.string().trim().max(500).optional(),
    lines: z.array(stockLineSchema).min(1).max(200),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.fromGodownId === d.toGodownId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['toGodownId'],
        message: 'Source and destination godowns must differ',
      });
    }
    checkUniqueItems(d.lines, ctx);
  });

const adjustmentStockSchema = z
  .object({
    godownId: objectIdString,
    direction: z.enum(['IN', 'OUT']).default('IN'),
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
    movementDate: z.string().refine(notFutureDateIst, 'movementDate cannot be in the future').optional(),
    lines: z.array(stockLineSchema).min(1).max(200),
  })
  .strict()
  .superRefine((d, ctx) => checkUniqueItems(d.lines, ctx));

const reverseMovementSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

module.exports = {
  createInvCategorySchema,
  updateInvCategorySchema,
  createGodownSchema,
  updateGodownSchema,
  createSupplierSchema,
  updateSupplierSchema,
  createItemSchema,
  updateItemSchema,
  openingStockSchema,
  inwardStockSchema,
  outwardStockSchema,
  transferStockSchema,
  adjustmentStockSchema,
  reverseMovementSchema,
};
