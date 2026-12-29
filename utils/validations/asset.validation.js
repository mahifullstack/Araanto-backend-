const mongoose = require('mongoose');
const { z } = require('zod');
const { ASSET_STATUS_VALUES } = require('../../models/Asset');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const createAssetCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed'),
    types: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updateAssetCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    types: z.array(z.string().trim().min(1).max(60)).max(50).optional(),
    isActive: z.boolean().optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const createAssetSchema = z
  .object({
    customerId: objectIdString.optional(),
    workTicketId: objectIdString.optional(),
    name: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed'),
    categoryId: objectIdString,
    type: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(80).optional(),
    model: z.string().trim().max(80).optional(),
    serialNumber: z.string().trim().max(100).transform((v) => (v ? v.toUpperCase() : null)).nullable().optional(),
    referenceNumber: z.string().trim().max(100).optional(),
    savedLocationId: objectIdString.optional(),
    placement: z.string().trim().max(200).optional(),
    installedOn: z.string().datetime().optional(),
    installedBy: z.array(objectIdString).max(10).optional(),
    installationNotes: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    warrantyEndDate: z.string().datetime().optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.customerId && !d.workTicketId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'customerId or workTicketId is required',
      });
    }
    const now = Date.now();
    if (d.installedOn && new Date(d.installedOn).getTime() > now) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['installedOn'],
        message: 'installedOn cannot be in the future',
      });
    }
    if (d.installedOn && d.warrantyEndDate && new Date(d.warrantyEndDate) < new Date(d.installedOn)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['warrantyEndDate'],
        message: 'warrantyEndDate cannot be before installedOn',
      });
    }
  });

const updateAssetSchema = z
  .object({
    name: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    categoryId: objectIdString.optional(),
    type: z.string().trim().max(80).optional(),
    brand: z.string().trim().max(80).optional(),
    model: z.string().trim().max(80).optional(),
    serialNumber: z.string().trim().max(100).transform((v) => (v ? v.toUpperCase() : null)).nullable().optional(),
    referenceNumber: z.string().trim().max(100).optional(),
    savedLocationId: objectIdString.optional(),
    placement: z.string().trim().max(200).optional(),
    installedOn: z.string().datetime().optional(),
    installationNotes: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    warrantyEndDate: z.string().datetime().nullable().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const updateAssetStatusSchema = z
  .object({
    status: z.enum(ASSET_STATUS_VALUES),
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
    replacedByAssetId: objectIdString.optional(),
  })
  .strict();

const listAssetsQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    categoryId: objectIdString.optional(),
    status: z.enum(ASSET_STATUS_VALUES).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const assetHistoryQuerySchema = z
  .object({
    section: z.enum(['tickets', 'activity', 'repairs', 'challans']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const linkAssetSchema = z
  .object({
    assetId: objectIdString,
  })
  .strict();

const unlinkAssetSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const updateFileVisibilitySchema = z
  .object({
    visibleToCustomer: z.boolean(),
  })
  .strict();

module.exports = {
  createAssetCategorySchema,
  updateAssetCategorySchema,
  createAssetSchema,
  updateAssetSchema,
  updateAssetStatusSchema,
  listAssetsQuerySchema,
  assetHistoryQuerySchema,
  linkAssetSchema,
  unlinkAssetSchema,
  updateFileVisibilitySchema,
};
