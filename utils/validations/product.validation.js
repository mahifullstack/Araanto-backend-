const mongoose = require('mongoose');
const { z } = require('zod');
const { PRODUCT_STATUS_VALUES } = require('../../models/Product');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const specificationSchema = z
  .object({
    label: z.string().trim().min(1).max(100).refine(rejectHtml, 'HTML tags are not allowed'),
    value: z.string().trim().min(1).max(300).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const createProductSchema = z
  .object({
    name: z
      .string({ required_error: 'Product name is required' })
      .trim()
      .min(2)
      .max(150)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    categoryId: objectIdString,
    shortDescription: z
      .string()
      .trim()
      .max(300)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    brand: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    model: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    specifications: z.array(specificationSchema).max(30).optional(),
    price: z.coerce.number().min(0).nullable().optional(),
    showPrice: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
  })
  .strict();

const updateProductSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(150)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    categoryId: objectIdString.optional(),
    shortDescription: z
      .string()
      .trim()
      .max(300)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    description: z
      .string()
      .trim()
      .max(5000)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    brand: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    model: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    specifications: z.array(specificationSchema).max(30).optional(),
    price: z.coerce.number().min(0).nullable().optional(),
    showPrice: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const updateProductStatusSchema = z
  .object({
    status: z.enum(PRODUCT_STATUS_VALUES),
  })
  .strict();

const listProductsQuerySchema = z
  .object({
    status: z.enum(PRODUCT_STATUS_VALUES).optional(),
    categoryId: objectIdString.optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const updateImageMetaSchema = z
  .object({
    alt: z.string().trim().max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
    isPrimary: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

module.exports = {
  createProductSchema,
  updateProductSchema,
  updateProductStatusSchema,
  listProductsQuerySchema,
  updateImageMetaSchema,
};
