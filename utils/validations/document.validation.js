const mongoose = require('mongoose');
const { z } = require('zod');
const { DOCUMENT_CATEGORIES, DOCUMENT_STATUS_VALUES } = require('../../models/Document');
const { getIstDayBounds } = require('../dates');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const notFutureDateIst = (val) => {
  const dt = new Date(val);
  if (Number.isNaN(dt.getTime())) return false;
  return dt.getTime() <= getIstDayBounds(new Date()).endOfDay.getTime();
};

const updateDocumentSchema = z
  .object({
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    title: z.string().trim().min(2).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    description: z.string().trim().max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    referenceNo: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    documentDate: z.string().refine(notFutureDateIst, 'documentDate cannot be in the future').nullable().optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

const visibilitySchema = z
  .object({
    visibleToCustomer: z.boolean(),
  })
  .strict();

const archiveSchema = z
  .object({
    reason: z.string().trim().min(3).max(500).refine(rejectHtml, 'HTML tags are not allowed'),
  })
  .strict();

const listDocumentsQuerySchema = z
  .object({
    customerId: objectIdString.optional(),
    category: z.enum(DOCUMENT_CATEGORIES).optional(),
    status: z.enum(DOCUMENT_STATUS_VALUES).optional(),
    visible: z.enum(['true', 'false']).optional(),
    search: z.string().trim().max(100).optional(),
    from: z.string().optional(),
    to: z.string().optional(),
    sort: z.enum(['-documentDate', '-createdAt']).default('-createdAt'),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  updateDocumentSchema,
  visibilitySchema,
  archiveSchema,
  listDocumentsQuerySchema,
};
