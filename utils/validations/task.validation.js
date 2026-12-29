const mongoose = require('mongoose');
const { z } = require('zod');
const { SERVICE_ICON_KEYS } = require('../../models/ServiceCategory');
const { COMPLAINT_STATUS_VALUES, COMPLAINT_PRIORITY_VALUES } = require('../../models/Complaint');
const { locationInputSchema } = require('./complaint.validation');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const createServiceCategorySchema = z
  .object({
    name: z
      .string({ required_error: 'Category name is required' })
      .trim()
      .min(2)
      .max(80)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    color: z
      .string()
      .trim()
      .regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be #RRGGBB')
      .default('#3B82F6'),
    iconKey: z.enum(SERVICE_ICON_KEYS).default('other'),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updateServiceCategorySchema = z
  .object({
    name: z.string().trim().min(2).max(80).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    color: z.string().trim().regex(/^#[0-9A-Fa-f]{6}$/, 'Color must be #RRGGBB').optional(),
    iconKey: z.enum(SERVICE_ICON_KEYS).optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const createWorkTaskSchema = z
  .object({
    customerId: objectIdString,
    title: z
      .string({ required_error: 'Title is required' })
      .trim()
      .min(2)
      .max(150)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    description: z.string().trim().max(3000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    serviceCategoryId: objectIdString,
    location: locationInputSchema,
  })
  .strict();

const updateTaskSchema = z
  .object({
    title: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    description: z.string().trim().max(3000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    serviceCategoryId: objectIdString.optional(),
    location: locationInputSchema.optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const taskFilterQuerySchema = z
  .object({
    bucket: z.enum(['new', 'today', 'upcoming']).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    days: z.coerce.number().int().min(1).max(5).optional(),
    customerId: objectIdString.optional(),
    engineerId: objectIdString.optional(),
    area: z.string().trim().max(100).optional(),
    categoryId: objectIdString.optional(),
    assetId: objectIdString.optional(),
    priority: z.enum(COMPLAINT_PRIORITY_VALUES).optional(),
    status: z.enum(COMPLAINT_STATUS_VALUES).optional(),
    taskType: z.enum(['COMPLAINT', 'WORK']).optional(),
    search: z.string().trim().max(100).optional(),
    ageFrom: z.coerce.number().int().min(0).optional(),
    ageTo: z.coerce.number().int().min(0).optional(),
    agePreset: z.string().trim().max(20).optional(),
    ageState: z.enum(['open', 'resolved']).optional(),
    sort: z.enum(['oldest', 'newest']).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.days !== undefined && (d.from || d.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['days'],
        message: 'days cannot be combined with from/to',
      });
    }
    if (d.from && d.to && new Date(d.from) > new Date(d.to)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['from'],
        message: 'from must not be after to',
      });
    }
  });

const taskHistoryQuerySchema = z
  .object({
    engineerId: objectIdString.optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createServiceCategorySchema,
  updateServiceCategorySchema,
  createWorkTaskSchema,
  updateTaskSchema,
  taskFilterQuerySchema,
  taskHistoryQuerySchema,
};
