const mongoose = require('mongoose');
const { z } = require('zod');
const { PAYMENT_MODES } = require('../../models/Payment');
const { rejectHtml } = require('../text');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const allocationInputSchema = z
  .object({
    invoiceId: objectIdString,
    amountPaise: z.number().int().min(1),
  })
  .strict();

const createPaymentSchema = z
  .object({
    customerId: objectIdString,
    paymentDate: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid paymentDate'),
    amountPaise: z.number().int().min(1),
    mode: z.enum(PAYMENT_MODES),
    referenceNo: z.string().trim().max(120).optional(),
    allocations: z.array(allocationInputSchema).default([]),
  })
  .strict();

const allocatePaymentSchema = z
  .object({
    allocations: z.array(allocationInputSchema).min(1),
  })
  .strict();

const reversePaymentSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const openingBalanceSchema = z
  .object({
    debitPaise: z.number().int().min(0).default(0),
    creditPaise: z.number().int().min(0).default(0),
    entryDate: z.string().optional(),
    note: z.string().trim().max(500).optional(),
  })
  .strict();

const adjustmentSchema = z
  .object({
    direction: z.enum(['DEBIT', 'CREDIT']),
    amountPaise: z.number().int().min(1),
    entryDate: z.string().optional(),
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

module.exports = {
  createPaymentSchema,
  allocatePaymentSchema,
  reversePaymentSchema,
  openingBalanceSchema,
  adjustmentSchema,
};
