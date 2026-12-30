const { z } = require('zod');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');
const codeString = z.string().trim().toUpperCase().regex(/^[A-Z0-9_]{2,40}$/, 'Code must be 2-40 chars (A-Z, 0-9, _)');
const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Color must be hex (#RRGGBB)');

const metaSchema = z
  .object({
    color: hexColor.optional().nullable(),
    iconKey: z.string().trim().max(50).optional().nullable(),
  })
  .strict();

const createMasterSchema = z
  .object({
    code: codeString.optional(),
    name: z.string().trim().min(2).max(100),
    parentId: objectIdString.optional().nullable(),
    sortOrder: z.number().int().min(0).optional().default(0),
    meta: metaSchema.optional(),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

const updateMasterSchema = z
  .object({
    name: z.string().trim().min(2).max(100).optional(),
    sortOrder: z.number().int().min(0).optional(),
    meta: metaSchema.optional(),
  })
  .strict();

const statusMasterSchema = z
  .object({
    isActive: z.boolean(),
  })
  .strict();

const upsertCategoryMappingSchema = z
  .object({
    areaIds: z.array(objectIdString).optional().default([]),
    locationIds: z.array(objectIdString).optional().default([]),
  })
  .strict();

module.exports = {
  createMasterSchema,
  updateMasterSchema,
  statusMasterSchema,
  upsertCategoryMappingSchema,
};
