const { z } = require('zod');
const { ROLES } = require('../../config/constants');
const { KRA_PERIODS } = require('../../models/KraTemplate');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');
const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const kraItemSchema = z
  .object({
    title: z.string().trim().min(2).max(150),
    description: z.string().trim().max(500).optional().default(''),
    metricKey: z.string().trim().min(1).max(80).optional().nullable(),
    targetValue: z.number().min(0).optional().nullable(),
    period: z.enum(KRA_PERIODS).optional().default('MONTHLY'),
    weightPercent: z.number().min(0).max(100).optional().nullable(),
  })
  .strict();

const createKraTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    role: z.enum([ROLES.SALES, ROLES.ENGINEER, ROLES.ADMIN, ROLES.ACCOUNTANT]),
    items: z.array(kraItemSchema).min(1).max(50),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

const updateKraTemplateSchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    items: z.array(kraItemSchema).min(1).max(50).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const createKraAssignmentSchema = z
  .object({
    userId: objectIdString,
    templateId: objectIdString,
    periodStart: dateKeyString,
    periodEnd: dateKeyString,
  })
  .strict();

const manualEntryInputSchema = z
  .object({
    itemId: objectIdString,
    actual: z.number().optional().nullable(),
    remarks: z.string().trim().max(1000).optional().default(''),
  })
  .strict();

const createReviewSchema = z
  .object({
    userId: objectIdString,
    periodStart: dateKeyString,
    periodEnd: dateKeyString,
    assignmentId: objectIdString.optional().nullable(),
    manualEntries: z.array(manualEntryInputSchema).optional().default([]),
    strengths: z.string().trim().max(2000).optional().default(''),
    improvements: z.string().trim().max(2000).optional().default(''),
    overallRemarks: z.string().trim().max(2000).optional().default(''),
  })
  .strict();

const updateReviewSchema = z
  .object({
    assignmentId: objectIdString.optional().nullable(),
    manualEntries: z.array(manualEntryInputSchema).optional(),
    strengths: z.string().trim().max(2000).optional(),
    improvements: z.string().trim().max(2000).optional(),
    overallRemarks: z.string().trim().max(2000).optional(),
  })
  .strict();

const reviseReviewSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
    manualEntries: z.array(manualEntryInputSchema).optional(),
    strengths: z.string().trim().max(2000).optional(),
    improvements: z.string().trim().max(2000).optional(),
    overallRemarks: z.string().trim().max(2000).optional(),
    refreshSnapshot: z.boolean().optional().default(true),
  })
  .strict();

module.exports = {
  createKraTemplateSchema,
  updateKraTemplateSchema,
  createKraAssignmentSchema,
  createReviewSchema,
  updateReviewSchema,
  reviseReviewSchema,
};
