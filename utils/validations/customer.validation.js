const mongoose = require('mongoose');
const { z } = require('zod');
const { USER_STATUS_VALUES } = require('../../config/constants');
const { CUSTOMER_TYPE_VALUES, CUSTOMER_SOURCE_VALUES } = require('../../models/CustomerProfile');
const { mobileSchema, emailSchema } = require('./auth.validation');
const { rejectHtml } = require('../text');

const GSTIN_REGEX = /^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z]{1}[1-9A-Z]{1}Z[0-9A-Z]{1}$/;
const PINCODE_REGEX = /^\d{6}$/;

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const addressSchema = z
  .object({
    line1: z.string().trim().max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    line2: z.string().trim().max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    area: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    city: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    state: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    pincode: z
      .string()
      .trim()
      .refine((v) => v === '' || PINCODE_REGEX.test(v), 'Pincode must be exactly 6 digits')
      .optional(),
  })
  .strict();

const gstSchema = z
  .string()
  .trim()
  .toUpperCase()
  .refine((v) => v === '' || GSTIN_REGEX.test(v), 'Invalid GSTIN format')
  .transform((v) => (v === '' ? null : v))
  .nullable()
  .optional();

const optionalMobileSchema = z
  .union([mobileSchema, z.literal(''), z.null()])
  .transform((v) => (v === '' ? null : v))
  .optional();

const optionalEmailSchema = z
  .union([emailSchema, z.literal(''), z.null()])
  .transform((v) => (v === '' ? null : v))
  .optional();

const addressOrArraySchema = z
  .union([addressSchema, z.array(addressSchema).max(10)])
  .optional();

const BASE64_IMAGE_REGEX = /^data:image\/(jpeg|jpg|png|webp);base64,[A-Za-z0-9+/=\s]+$/i;

const baseProfileFields = {
  companyName: z.string().trim().max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  contactPerson: z.string().trim().max(100).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  alternateMobile: optionalMobileSchema,
  email: optionalEmailSchema,
  address: addressOrArraySchema,
  gstNumber: gstSchema,
  profilePhoto: z
    .string()
    .trim()
    .nullable()
    .refine(
      (v) => v === null || v === '' || v.length <= 500 || BASE64_IMAGE_REGEX.test(v),
      'profilePhoto must be a URL/path (<=500 chars) or a valid base64 JPG/PNG/WEBP image'
    )
    .transform((v) => (v === '' ? null : v))
    .optional(),
};

const createCustomerSchema = z
  .object({
    name: z
      .string({ required_error: 'Name is required' })
      .trim()
      .min(2)
      .max(100)
      .refine(rejectHtml, 'HTML tags are not allowed'),
    mobile: mobileSchema,
    ...baseProfileFields,
    notes: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict()
  .superRefine((data, ctx) => {
    if (data.alternateMobile && data.alternateMobile === data.mobile) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['alternateMobile'],
        message: 'Alternate mobile must differ from primary mobile',
      });
    }
  });

const updateCustomerSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    ...baseProfileFields,
    notes: z.string().trim().max(2000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
  })
  .strict();

const updateMyProfileSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2)
      .max(100)
      .refine(rejectHtml, 'HTML tags are not allowed')
      .optional(),
    ...baseProfileFields,
  })
  .strict()
  .refine((data) => Object.keys(data).length > 0, {
    message: 'At least one field must be provided for update',
  });

const updateCustomerTypeSchema = z
  .object({
    customerType: z.enum(CUSTOMER_TYPE_VALUES).nullable(),
  })
  .strict();

const updateCustomerMobileSchema = z
  .object({
    mobile: mobileSchema,
  })
  .strict();

const updateCustomerStatusSchema = z
  .object({
    status: z.enum(USER_STATUS_VALUES),
  })
  .strict();

const listCustomersQuerySchema = z
  .object({
    search: z.string().trim().max(100).optional(),
    customerType: z.enum([...CUSTOMER_TYPE_VALUES, 'UNCLASSIFIED']).optional(),
    source: z.enum(CUSTOMER_SOURCE_VALUES).optional(),
    status: z.enum(USER_STATUS_VALUES).optional(),
    city: z.string().trim().max(100).optional(),
    createdBy: objectIdString.optional(),
    from: z.string().datetime().optional(),
    to: z.string().datetime().optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
    sort: z.enum(['name', '-createdAt']).default('-createdAt'),
  })
  .strict();

const customerHistoryQuerySchema = z
  .object({
    section: z.string().trim().max(50).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

module.exports = {
  createCustomerSchema,
  updateCustomerSchema,
  updateMyProfileSchema,
  updateCustomerTypeSchema,
  updateCustomerMobileSchema,
  updateCustomerStatusSchema,
  listCustomersQuerySchema,
  customerHistoryQuerySchema,
};
