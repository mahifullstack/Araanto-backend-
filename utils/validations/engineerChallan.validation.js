const mongoose = require('mongoose');
const { z } = require('zod');
const { ENGINEER_CHALLAN_STATUS_VALUES } = require('../../models/EngineerChallan');
const { getIstDayBounds } = require('../dates');
const { hasMax3Decimals } = require('../quantity');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const notFutureDateIst = (val) => {
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() <= getIstDayBounds(new Date()).endOfDay.getTime();
};

const qtyNonNeg = z
  .number()
  .min(0, 'quantity cannot be negative')
  .refine(hasMax3Decimals, 'quantity allows at most 3 decimals');

const ecLineInputSchema = z
  .object({
    officeItemId: objectIdString,
    used: qtyNonNeg.default(0),
    returned: qtyNonNeg.default(0),
    damaged: qtyNonNeg.default(0),
    missing: qtyNonNeg.default(0),
    serialsUsed: z.array(z.string().trim().min(1).max(100)).optional(),
    serialsReturned: z.array(z.string().trim().min(1).max(100)).optional(),
    remarks: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const ecAdditionalInputSchema = z
  .object({
    itemName: z.string().trim().min(1).max(200).refine(rejectHtml, 'HTML tags are not allowed'),
    unit: z.enum(['NOS', 'PCS', 'SET', 'METER', 'KG', 'OTHER']).default('NOS'),
    quantityTaken: z.number().positive().refine(hasMax3Decimals, 'quantity allows at most 3 decimals'),
    used: qtyNonNeg.default(0),
    returned: qtyNonNeg.default(0),
    reason: z.string().trim().min(2).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
    source: z.enum(['EXTRA_ISSUE', 'PURCHASED', 'OTHER']).default('OTHER'),
  })
  .strict()
  .superRefine((a, ctx) => {
    if (a.used + a.returned > a.quantityTaken + 1e-9) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['used'],
        message: 'used + returned cannot exceed quantityTaken',
      });
    }
  });

const checkUniqueOfficeItems = (lines, ctx) => {
  if (!Array.isArray(lines)) return;
  const seen = new Set();
  for (const l of lines) {
    if (seen.has(l.officeItemId)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['lines'],
        message: `Duplicate officeItemId: ${l.officeItemId}`,
      });
      return;
    }
    seen.add(l.officeItemId);
  }
};

const createEngineerChallanSchema = z
  .object({
    officeChallanId: objectIdString,
    visitDate: z
      .string()
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid visitDate')
      .refine(notFutureDateIst, 'visitDate cannot be in the future (IST)'),
    lines: z.array(ecLineInputSchema).default([]),
    additionalItems: z.array(ecAdditionalInputSchema).default([]),
    remarks: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .superRefine((d, ctx) => checkUniqueOfficeItems(d.lines, ctx));

const updateEngineerChallanSchema = z
  .object({
    visitDate: z
      .string()
      .refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid visitDate')
      .refine(notFutureDateIst, 'visitDate cannot be in the future (IST)')
      .optional(),
    lines: z.array(ecLineInputSchema).optional(),
    additionalItems: z.array(ecAdditionalInputSchema).optional(),
    remarks: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' })
  .superRefine((d, ctx) => checkUniqueOfficeItems(d.lines, ctx));

const setMaterialHolderSchema = z
  .object({
    materialHolderId: objectIdString,
  })
  .strict();

const approveEngineerChallanSchema = z
  .object({
    additionalDecisions: z
      .array(
        z.object({
          lineId: objectIdString,
          decision: z.enum(['APPROVED', 'REJECTED']),
        })
      )
      .default([]),
    remarks: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const rejectEngineerChallanSchema = z
  .object({
    remarks: z.string().trim().min(3).max(1000).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const closeReconciliationSchema = z
  .object({
    reason: z.string().trim().min(5).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const setChallanAmountSchema = z
  .object({
    valuePaise: z.number().int().min(0),
    note: z.string().trim().max(500).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const listEngineerChallansQuerySchema = z
  .object({
    status: z.enum(ENGINEER_CHALLAN_STATUS_VALUES).optional(),
    engineerId: objectIdString.optional(),
    complaintId: objectIdString.optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createEngineerChallanSchema,
  updateEngineerChallanSchema,
  setMaterialHolderSchema,
  approveEngineerChallanSchema,
  rejectEngineerChallanSchema,
  closeReconciliationSchema,
  setChallanAmountSchema,
  listEngineerChallansQuerySchema,
};
