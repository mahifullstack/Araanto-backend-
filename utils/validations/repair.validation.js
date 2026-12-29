const mongoose = require('mongoose');
const { z } = require('zod');
const {
  REPAIR_STATUS_VALUES,
  REPAIR_SOURCES,
  REPAIR_PRIORITIES,
  CURRENT_LOC_TYPES,
  MATERIAL_TYPES,
} = require('../../models/Repair');
const { REPAIR_LOCATION_TYPES } = require('../../models/RepairLocation');
const { getIstDayBounds } = require('../dates');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const notFutureDateIst = (val) => {
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() <= getIstDayBounds(new Date()).endOfDay.getTime();
};

const createRepairCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed'),
    subcategories: z
      .array(
        z.object({
          name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed'),
        })
      )
      .max(50)
      .optional(),
  })
  .strict();

const updateRepairCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    isActive: z.boolean().optional(),
    subcategories: z
      .array(
        z.object({
          name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed'),
          isActive: z.boolean().optional(),
        })
      )
      .max(50)
      .optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const createRepairLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(100).refine(rejectHtml, 'HTML tags are not allowed'),
    type: z.enum(REPAIR_LOCATION_TYPES).default('WORKSHOP'),
    address: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    contactPerson: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const updateRepairLocationSchema = z
  .object({
    name: z.string().trim().min(2).max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    type: z.enum(REPAIR_LOCATION_TYPES).optional(),
    address: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    contactPerson: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const currentLocationInputSchema = z
  .object({
    type: z.enum(CURRENT_LOC_TYPES),
    locationId: objectIdString.optional(),
    addressText: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const createRepairSchema = z
  .object({
    source: z.enum(REPAIR_SOURCES).default('ADMIN'),
    customerId: objectIdString.optional(),
    complaintId: objectIdString.optional(),
    assetId: objectIdString.optional(),
    itemName: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed'),
    serialNumber: z.string().trim().max(100).optional(),
    problemDescription: z.string().trim().min(3).max(3000).refine(rejectHtml, 'HTML tags are not allowed'),
    repairDate: z
      .string()
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid repairDate')
      .refine(notFutureDateIst, 'repairDate cannot be in the future (IST)'),
    categoryId: objectIdString,
    subcategoryId: objectIdString.optional(),
    priority: z.enum(REPAIR_PRIORITIES).default('NORMAL'),
    currentLocation: currentLocationInputSchema.optional(),
    expectedCompletionDate: z.string().datetime().optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.source !== 'INTERNAL' && !d.customerId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['customerId'],
        message: 'customerId is required unless source is INTERNAL',
      });
    }
  });

const updateRepairSchema = z
  .object({
    itemName: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    serialNumber: z.string().trim().max(100).optional(),
    problemDescription: z.string().trim().min(3).max(3000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    categoryId: objectIdString.optional(),
    subcategoryId: objectIdString.nullable().optional(),
    priority: z.enum(REPAIR_PRIORITIES).optional(),
    inspectionNotes: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    expectedCompletionDate: z.string().datetime().nullable().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const assignRepairSchema = z
  .object({
    userIds: z.array(objectIdString).min(1).max(10),
    leadId: objectIdString,
    currentLocation: currentLocationInputSchema.optional(),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (!d.userIds.includes(d.leadId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['leadId'],
        message: 'leadId must be included in userIds',
      });
    }
    if (new Set(d.userIds).size !== d.userIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['userIds'],
        message: 'Duplicate userIds are not allowed',
      });
    }
  });

const statusChangeSchema = z
  .object({
    to: z.enum(REPAIR_STATUS_VALUES),
    note: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    workDone: z.string().trim().max(3000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    receivedByName: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    currentLocation: currentLocationInputSchema.optional(),
  })
  .strict();

const movementInputSchema = z
  .object({
    to: currentLocationInputSchema,
    toCustodianId: objectIdString.nullable().optional(),
    note: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const progressInputSchema = z
  .object({
    note: z.string().trim().min(2).max(1000).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const materialInputSchema = z
  .object({
    type: z.enum(MATERIAL_TYPES),
    itemName: z.string().trim().min(1).max(150).refine(rejectHtml, 'HTML tags are not allowed'),
    quantity: z
      .number()
      .positive('quantity must be greater than 0')
      .refine((v) => Math.round(v * 1000) === v * 1000, 'quantity allows at most 3 decimals'),
    unit: z.string().trim().min(1).max(20).default('NOS'),
    remarks: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const voidMaterialSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const createRepairChallanSchema = z
  .object({
    items: z
      .array(
        z.object({
          itemName: z.string().trim().min(1).max(200).refine(rejectHtml, 'HTML tags are not allowed'),
          quantity: z.number().positive(),
          unit: z.enum(['NOS', 'PCS', 'SET', 'METER', 'KG', 'OTHER']).default('NOS'),
          serialNumbers: z.array(z.string().trim().min(1).max(100)).optional(),
          remarks: z.string().trim().max(500).optional(),
        })
      )
      .min(1)
      .max(100),
    remarks: z.string().trim().max(2000).optional(),
  })
  .strict();

const listRepairsQuerySchema = z
  .object({
    status: z.enum(REPAIR_STATUS_VALUES).optional(),
    categoryId: objectIdString.optional(),
    locationId: objectIdString.optional(),
    responsibleId: objectIdString.optional(),
    customerId: objectIdString.optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createRepairCategorySchema,
  updateRepairCategorySchema,
  createRepairLocationSchema,
  updateRepairLocationSchema,
  createRepairSchema,
  updateRepairSchema,
  assignRepairSchema,
  statusChangeSchema,
  movementInputSchema,
  progressInputSchema,
  materialInputSchema,
  voidMaterialSchema,
  createRepairChallanSchema,
  listRepairsQuerySchema,
};
