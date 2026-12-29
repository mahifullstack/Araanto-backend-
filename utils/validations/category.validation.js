const { z } = require('zod');
const { rejectHtml } = require('../text');

const createCategorySchema = z
  .object({
    name: z
      .string({ required_error: 'Category name is required' })
      .trim()
      .min(2, 'Name must be at least 2 characters')
      .max(80, 'Name must be at most 80 characters')
      .refine(rejectHtml, 'HTML tags are not allowed'),
    description: z
      .string()
      .trim()
      .max(1000, 'Description must be at most 1000 characters')
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
  })
  .strict();

const updateCategorySchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(80)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    description: z
      .string()
      .trim()
      .max(1000)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    sortOrder: z.coerce.number().int().min(0).max(100000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

module.exports = {
  createCategorySchema,
  updateCategorySchema,
};
