const mongoose = require('mongoose');
const { z } = require('zod');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const putEngineerProfileSchema = z
  .object({
    area: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    skills: z
      .array(z.string().trim().min(1).max(60).refine(rejectHtml, 'HTML tags are not allowed'))
      .max(30)
      .optional(),
  })
  .strict();

const assignComplaintSchema = z
  .object({
    engineerIds: z.array(objectIdString).min(1).max(10),
    leadId: objectIdString.optional(),
    scheduledStart: z.string().datetime().optional(),
    durationMinutes: z.coerce.number().int().min(15).max(720).default(60),
    optionId: objectIdString.nullable().optional(),
    instructions: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    reason: z.string().trim().min(5).max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    assignmentVersion: z.coerce.number().int().min(0),
  })
  .strict()
  .superRefine((data, ctx) => {
    const unique = new Set(data.engineerIds);
    if (unique.size !== data.engineerIds.length) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['engineerIds'],
        message: 'Duplicate engineerIds are not allowed',
      });
    }
    if (data.engineerIds.length > 1 && !data.leadId) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['leadId'],
        message: 'leadId is required when assigning multiple engineers',
      });
    }
    if (data.leadId && !unique.has(data.leadId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['leadId'],
        message: 'leadId must be included in engineerIds',
      });
    }
  });

const unassignComplaintSchema = z
  .object({
    reason: z.string({ required_error: 'Reason is required' }).trim().min(5).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
    assignmentVersion: z.coerce.number().int().min(0),
  })
  .strict();

const listAssignmentsQuerySchema = z
  .object({
    engineerId: objectIdString.optional(),
    engineerName: z.string().trim().max(100).optional(),
    customer: z.string().trim().max(100).optional(),
    complaintNo: z.string().trim().max(40).optional(),
    priority: z.enum(['NORMAL', 'HIGH', 'URGENT']).optional(),
    status: z.string().trim().max(40).optional(),
    assignmentStatus: z.enum(['UNASSIGNED', 'ASSIGNED']).optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    area: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const listEngineersQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    area: z.string().trim().max(100).optional(),
    city: z.string().trim().max(100).optional(),
    skill: z.string().trim().max(60).optional(),
    sort: z.enum(['workload', 'name']).default('workload'),
  })
  .strict();

const calendarQuerySchema = z
  .object({
    from: z.string().datetime(),
    to: z.string().datetime(),
  })
  .strict();

const decideReassignmentSchema = z
  .object({
    decision: z.enum(['APPROVED', 'REJECTED']),
    note: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const createAssignmentOptionSchema = z
  .object({
    label: z.string({ required_error: 'Label is required' }).trim().min(1).max(60).refine(rejectHtml, 'HTML tags are not allowed'),
    description: z.string().trim().max(300).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
  })
  .strict();

const updateAssignmentOptionSchema = z
  .object({
    label: z.string().trim().min(1).max(60).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    description: z.string().trim().max(300).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    sortOrder: z.coerce.number().int().min(0).max(1000).optional(),
    isActive: z.boolean().optional(),
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

module.exports = {
  putEngineerProfileSchema,
  assignComplaintSchema,
  unassignComplaintSchema,
  listAssignmentsQuerySchema,
  listEngineersQuerySchema,
  calendarQuerySchema,
  decideReassignmentSchema,
  createAssignmentOptionSchema,
  updateAssignmentOptionSchema,
};
