const { z } = require('zod');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');
const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const hhmmString = z.string().regex(/^\d{2}:\d{2}$/, 'Time must be HH:MM');

const contactSchema = z
  .object({
    email: z.string().trim().email().or(z.literal('')).optional(),
    address: z.string().trim().max(500).optional(),
    emergencyName: z.string().trim().max(120).optional(),
    emergencyMobile: z.string().trim().max(20).optional(),
  })
  .strict();

const createEmployeeSchema = z
  .object({
    userId: objectIdString,
    departmentId: objectIdString.optional().nullable(),
    designationId: objectIdString.optional().nullable(),
    joiningDate: dateKeyString,
    exitDate: dateKeyString.optional().nullable(),
    reportingManagerId: objectIdString.optional().nullable(),
    contact: contactSchema.optional(),
    employmentStatus: z.enum(['ACTIVE', 'ON_NOTICE', 'EXITED']).optional().default('ACTIVE'),
    workLocation: z.string().trim().max(150).optional().default(''),
    baseLocation: z.string().trim().max(150).optional().default(''),
    shiftId: objectIdString.optional().nullable(),
  })
  .strict();

const updateEmployeeSchema = z
  .object({
    departmentId: objectIdString.optional().nullable(),
    designationId: objectIdString.optional().nullable(),
    joiningDate: dateKeyString.optional(),
    exitDate: dateKeyString.optional().nullable(),
    reportingManagerId: objectIdString.optional().nullable(),
    contact: contactSchema.optional(),
    employmentStatus: z.enum(['ACTIVE', 'ON_NOTICE', 'EXITED']).optional(),
    workLocation: z.string().trim().max(150).optional(),
    baseLocation: z.string().trim().max(150).optional(),
    shiftId: objectIdString.optional().nullable(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const createMasterSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    isActive: z.boolean().optional().default(true),
  })
  .strict();

const updateMasterSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const createShiftSchema = z
  .object({
    name: z.string().trim().min(2).max(120),
    startTime: hhmmString,
    endTime: hhmmString,
    breakMinutes: z.number().int().min(0).max(360).optional().default(0),
    graceMinutes: z.number().int().min(0).max(180).optional().default(0),
    fullDayMinutes: z.number().int().min(60).max(1440),
    halfDayMinutes: z.number().int().min(30).max(1440),
    weeklyOffs: z.array(z.number().int().min(0).max(6)).optional().default([0]),
    isActive: z.boolean().optional().default(true),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.halfDayMinutes > data.fullDayMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'halfDayMinutes cannot exceed fullDayMinutes',
        path: ['halfDayMinutes'],
      });
    }
  });

const updateShiftSchema = z
  .object({
    name: z.string().trim().min(2).max(120).optional(),
    startTime: hhmmString.optional(),
    endTime: hhmmString.optional(),
    breakMinutes: z.number().int().min(0).max(360).optional(),
    graceMinutes: z.number().int().min(0).max(180).optional(),
    fullDayMinutes: z.number().int().min(60).max(1440).optional(),
    halfDayMinutes: z.number().int().min(30).max(1440).optional(),
    weeklyOffs: z.array(z.number().int().min(0).max(6)).optional(),
    isActive: z.boolean().optional(),
  })
  .strict();

const createHolidaySchema = z
  .object({
    date: dateKeyString,
    name: z.string().trim().min(2).max(150),
    isPaid: z.boolean().optional().default(true),
  })
  .strict();

const updateHolidaySchema = z
  .object({
    name: z.string().trim().min(2).max(150).optional(),
    isPaid: z.boolean().optional(),
  })
  .strict();

const createLeaveRecordSchema = z
  .object({
    employeeId: objectIdString,
    date: dateKeyString,
    portion: z.union([z.literal(0.5), z.literal(1)]),
    isPaid: z.boolean().optional().default(true),
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const voidLeaveSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

module.exports = {
  createEmployeeSchema,
  updateEmployeeSchema,
  createMasterSchema,
  updateMasterSchema,
  createShiftSchema,
  updateShiftSchema,
  createHolidaySchema,
  updateHolidaySchema,
  createLeaveRecordSchema,
  voidLeaveSchema,
};
