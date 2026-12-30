const { z } = require('zod');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const createOrderSchema = z
  .object({
    invoiceId: objectIdString,
    amountPaise: z.number().int().min(100).optional(),
  })
  .strict();

const verifyPaymentSchema = z
  .object({
    razorpay_order_id: z.string().trim().min(1),
    razorpay_payment_id: z.string().trim().min(1),
    razorpay_signature: z.string().trim().min(1),
  })
  .strict();

const reviewPaymentSchema = z
  .object({
    note: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const setCodAllowedSchema = z
  .object({
    codAllowed: z.boolean(),
  })
  .strict();

const createCodSchema = z
  .object({
    invoiceId: objectIdString,
  })
  .strict();

const cancelCodSchema = z
  .object({
    reason: z.string().trim().max(500).optional().default(''),
  })
  .strict();

const approveCodSchema = z
  .object({
    assignedTo: objectIdString.optional().nullable(),
  })
  .strict();

const rejectCodSchema = z
  .object({
    reason: z.string().trim().min(3).max(500),
  })
  .strict();

const collectCodSchema = z
  .object({
    collectedPaise: z.number().int().min(1),
  })
  .strict();

module.exports = {
  createOrderSchema,
  verifyPaymentSchema,
  reviewPaymentSchema,
  setCodAllowedSchema,
  createCodSchema,
  cancelCodSchema,
  approveCodSchema,
  rejectCodSchema,
  collectCodSchema,
};
