const { z } = require('zod');
const { APPROVAL_ACTIONS } = require('../../models/ApprovalRequest');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const createApprovalSchema = z
  .object({
    targetType: z.string().trim().min(2).max(40),
    targetId: objectIdString,
    action: z.enum(APPROVAL_ACTIONS),
    reason: z.string().trim().min(10).max(1000),
    referenceNote: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const approveSchema = z
  .object({
    password: z.string().min(1),
    remarks: z.string().trim().max(1000).optional().default(''),
  })
  .strict();

const rejectSchema = z
  .object({
    remarks: z.string().trim().min(3).max(1000),
  })
  .strict();

const completeReminderSchema = z
  .object({
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict();

module.exports = {
  createApprovalSchema,
  approveSchema,
  rejectSchema,
  completeReminderSchema,
};
