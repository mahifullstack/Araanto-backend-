const mongoose = require('mongoose');
const { z } = require('zod');
const { SALE_STATUS_VALUES } = require('../../models/Sale');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const saleItemInputSchema = z
  .object({
    productId: objectIdString.optional(),
    itemName: z.string().trim().min(1).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    description: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    quantity: z.coerce.number().positive('Quantity must be greater than 0'),
    ratePaise: z.coerce.number().int().min(0, 'ratePaise must be a non-negative integer'),
    discountPaise: z.coerce.number().int().min(0, 'discountPaise must be a non-negative integer').default(0),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (!data.productId && !data.itemName) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['itemName'],
        message: 'Either productId or itemName is required',
      });
    }
  });

const createSaleSchema = z
  .object({
    customerId: objectIdString,
    salesPersonId: objectIdString.optional(),
    enquiryId: objectIdString.optional(),
    saleDate: z.coerce.date().optional(),
    items: z.array(saleItemInputSchema).min(1).max(50),
    remarks: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const updateSaleSchema = z
  .object({
    saleDate: z.coerce.date().optional(),
    items: z.array(saleItemInputSchema).min(1).max(50).optional(),
    remarks: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const returnSaleSchema = z
  .object({
    reason: z
      .string({ required_error: 'Return reason is required' })
      .trim()
      .min(2)
      .max(1000)
      .refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const cancelSaleSchema = z
  .object({
    reason: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const listSalesQuerySchema = z
  .object({
    status: z.enum(SALE_STATUS_VALUES).optional(),
    customerId: objectIdString.optional(),
    salesPersonId: objectIdString.optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(['-saleDate', '-createdAt', '-totalPaise']).default('-saleDate'),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.from && data.to && new Date(data.from) > new Date(data.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'from date must not be after to date',
      });
    }
  });

module.exports = {
  createSaleSchema,
  updateSaleSchema,
  returnSaleSchema,
  cancelSaleSchema,
  listSalesQuerySchema,
};
