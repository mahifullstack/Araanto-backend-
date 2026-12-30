const { z } = require('zod');
const { VIDEO_PURPOSES, VIDEO_STATUSES } = require('../../models/VideoSession');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');
const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');

const instantSessionSchema = z
  .object({
    purpose: z.enum(VIDEO_PURPOSES),
    productId: objectIdString.optional().nullable(),
    complaintId: objectIdString.optional().nullable(),
    email: z.string().trim().email().optional(),
    pinCode: z.string().trim().min(4).max(10).optional(),
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const scheduleSessionSchema = z
  .object({
    purpose: z.enum(VIDEO_PURPOSES),
    date: dateKeyString,
    slot: z.string().trim().min(4).max(20),
    productId: objectIdString.optional().nullable(),
    complaintId: objectIdString.optional().nullable(),
    email: z.string().trim().email().optional(),
    pinCode: z.string().trim().min(4).max(10).optional(),
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const inviteSessionSchema = z
  .object({
    customerId: objectIdString,
    purpose: z.enum(VIDEO_PURPOSES),
    productId: objectIdString.optional().nullable(),
    complaintId: objectIdString.optional().nullable(),
    email: z.string().trim().email().optional(),
    pinCode: z.string().trim().min(4).max(10).optional(),
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const cancelSessionSchema = z
  .object({
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const updateStatusSchema = z
  .object({
    status: z.enum(VIDEO_STATUSES),
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const linkWebhookSchema = z
  .object({
    sessionId: objectIdString,
  })
  .strict();

module.exports = {
  instantSessionSchema,
  scheduleSessionSchema,
  inviteSessionSchema,
  cancelSessionSchema,
  updateStatusSchema,
  linkWebhookSchema,
};
