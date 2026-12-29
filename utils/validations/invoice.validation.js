const mongoose = require('mongoose');
const { z } = require('zod');
const { BILL_TYPES, INVOICE_STATUS_VALUES } = require('../../models/Invoice');
const { rejectHtml } = require('../text');

const objectIdString = z.string().refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const invoiceItemInputSchema = z
  .object({
    description: z.string().trim().min(1).max(300).refine(rejectHtml, 'HTML tags are not allowed'),
    productId: objectIdString.optional(),
    quantity: z.number().positive(),
    unit: z.string().trim().min(1).max(20).default('NOS'),
    ratePaise: z.number().int().min(0),
    discountPaise: z.number().int().min(0).default(0),
    taxRatePercent: z.number().min(0).max(100).default(0),
  })
  .strict();

const createInvoiceSchema = z
  .object({
    billType: z.enum(BILL_TYPES).default('PAKKA'),
    customerId: objectIdString,
    invoiceDate: z.string().refine((v) => !Number.isNaN(new Date(v).getTime()), 'Invalid invoiceDate'),
    dueDate: z.string().optional(),
    items: z.array(invoiceItemInputSchema).min(1).max(100),
    roundOffPaise: z.number().int().min(-100).max(100).default(0),
    taxBreakup: z
      .object({
        cgstPaise: z.number().int().min(0).default(0),
        sgstPaise: z.number().int().min(0).default(0),
        igstPaise: z.number().int().min(0).default(0),
      })
      .strict()
      .optional(),
    challanIds: z.array(objectIdString).optional(),
    saleId: objectIdString.optional(),
    complaintId: objectIdString.optional(),
    assetId: objectIdString.optional(),
    category: z.string().trim().max(80).optional(),
  })
  .strict();

const updateInvoiceSchema = z
  .object({
    items: z.array(invoiceItemInputSchema).min(1).max(100).optional(),
    roundOffPaise: z.number().int().min(-100).max(100).optional(),
    dueDate: z.string().nullable().optional(),
    category: z.string().trim().max(80).optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0);

const cancelInvoiceSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const releaseInvoiceSchema = z
  .object({
    releasedToCustomer: z.boolean(),
  })
  .strict();

const createCreditNoteSchema = z
  .object({
    date: z.string().optional(),
    amountPaise: z.number().int().min(1),
    taxPaise: z.number().int().min(0).default(0),
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const challanChargeSchema = z
  .object({
    chargeable: z.boolean(),
    valuePaise: z.number().int().min(0),
  })
  .strict();

const listInvoicesQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    status: z.enum(INVOICE_STATUS_VALUES).optional(),
    billType: z.enum(BILL_TYPES).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createInvoiceSchema,
  updateInvoiceSchema,
  cancelInvoiceSchema,
  releaseInvoiceSchema,
  createCreditNoteSchema,
  challanChargeSchema,
  listInvoicesQuerySchema,
};
