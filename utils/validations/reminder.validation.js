const mongoose = require('mongoose');
const { z } = require('zod');
const { env } = require('../../config/env');
const {
  REMINDER_KINDS,
  REMINDER_RULES,
  REMINDER_REPEATS,
  REMINDER_STATUSES,
} = require('../../models/Reminder');
const { rejectHtml } = require('../text');

const objectIdString = z
  .string()
  .refine((val) => mongoose.Types.ObjectId.isValid(val), 'Invalid ID format');

const createReminderSchema = z
  .object({
    kind: z.enum(Object.values(REMINDER_KINDS)),
    ruleType: z.enum(Object.values(REMINDER_RULES)).nullable().optional(),
    title: z.string({ required_error: 'Title is required' }).trim().min(1).max(150).refine(rejectHtml, 'HTML tags are not allowed'),
    message: z.string({ required_error: 'Message is required' }).trim().min(1).max(1000).refine(rejectHtml, 'HTML tags are not allowed'),
    filters: z
      .object({
        area: z.string().trim().max(100).optional(),
        serviceCategoryId: objectIdString.nullable().optional(),
        engineerIds: z.array(objectIdString).optional(),
      })
      .strict()
      .optional(),
    recipientIds: z.array(objectIdString).optional(),
    repeat: z.enum(Object.values(REMINDER_REPEATS)).default(REMINDER_REPEATS.ONCE),
    intervalMinutes: z.coerce
      .number()
      .int()
      .min(env.REMINDER_MIN_INTERVAL_MINUTES)
      .max(10080)
      .nullable()
      .optional(),
    timeOfDay: z.string().regex(/^\d{2}:\d{2}$/, 'timeOfDay must be HH:MM').nullable().optional(),
    daysOfWeek: z.array(z.coerce.number().int().min(0).max(6)).max(7).optional(),
    startAt: z.coerce.date().optional(),
    endAt: z.coerce.date().nullable().optional(),
    sound: z.boolean().default(false),
  })
  .strict()
  .superRefine((d, ctx) => {
    if (d.kind === REMINDER_KINDS.CUSTOM && (!d.recipientIds || d.recipientIds.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['recipientIds'],
        message: 'At least one recipientId is required for CUSTOM reminders',
      });
    }
    if (d.kind === REMINDER_KINDS.RULE && !d.ruleType) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['ruleType'],
        message: 'ruleType is required for RULE reminders',
      });
    }
    if (d.repeat === REMINDER_REPEATS.INTERVAL && !d.intervalMinutes) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['intervalMinutes'],
        message: 'intervalMinutes is required when repeat=INTERVAL',
      });
    }
    if (d.endAt && d.startAt && d.endAt <= d.startAt) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ['endAt'],
        message: 'endAt must be after startAt',
      });
    }
  });

const updateReminderSchema = z
  .object({
    title: z.string().trim().min(1).max(150).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    message: z.string().trim().min(1).max(1000).refine(rejectHtml, 'HTML tags are not allowed').optional(),
    status: z.enum(Object.values(REMINDER_STATUSES)).optional(),
    sound: z.boolean().optional(),
    endAt: z.coerce.date().nullable().optional(),
    intervalMinutes: z.coerce
      .number()
      .int()
      .min(env.REMINDER_MIN_INTERVAL_MINUTES)
      .max(10080)
      .nullable()
      .optional(),
  })
  .strict()
  .refine((d) => Object.keys(d).length > 0, { message: 'At least one field is required' });

module.exports = {
  createReminderSchema,
  updateReminderSchema,
};
