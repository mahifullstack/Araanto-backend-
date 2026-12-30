const { z } = require('zod');
const { PRORATION_BASES } = require('../../models/PayrollPolicy');

const dateKeyString = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Date must be YYYY-MM-DD');
const monthString = z.string().regex(/^\d{4}-\d{2}$/, 'Month must be YYYY-MM');

const createPolicySchema = z
  .object({
    effectiveFrom: monthString,
    prorationBasis: z.enum(PRORATION_BASES),
    paidWeeklyOff: z.boolean().optional().default(true),
    paidHoliday: z.boolean().optional().default(true),
    overtimeEnabled: z.boolean().optional().default(false),
    overtimeRatePaisePerHour: z.number().int().min(0).optional().default(0),
    lateRuleEnabled: z.boolean().optional().default(false),
    lateCountPerHalfDay: z.number().int().min(1).optional().default(3),
    roundingPaise: z.number().int().min(1).optional().default(100),
  })
  .strict();

const salaryComponentSchema = z
  .object({
    code: z.string().trim().min(1).max(40),
    label: z.string().trim().min(1).max(120),
    type: z.enum(['EARNING', 'DEDUCTION']),
    amountPaise: z.number().int().min(0),
    prorate: z.boolean().optional().default(true),
  })
  .strict();

const createSalaryStructureSchema = z
  .object({
    effectiveFrom: dateKeyString,
    components: z.array(salaryComponentSchema).min(1).max(50),
  })
  .strict();

const createPayrollRunSchema = z
  .object({
    month: monthString,
  })
  .strict();

const reopenPayrollRunSchema = z
  .object({
    reason: z.string().trim().min(5).max(500),
  })
  .strict();

const addAdjustmentSchema = z
  .object({
    type: z.enum(['ADDITION', 'DEDUCTION']),
    label: z.string().trim().min(2).max(120),
    amountPaise: z.number().int().min(1),
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

const updatePaymentStatusSchema = z
  .object({
    paymentStatus: z.enum(['PENDING', 'PAID', 'HOLD']),
    paidOn: z.string().datetime().optional().nullable(),
    paymentReference: z.string().trim().max(150).optional().default(''),
  })
  .strict();

module.exports = {
  createPolicySchema,
  createSalaryStructureSchema,
  createPayrollRunSchema,
  reopenPayrollRunSchema,
  addAdjustmentSchema,
  updatePaymentStatusSchema,
};
