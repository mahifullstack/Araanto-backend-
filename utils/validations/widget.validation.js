const { z } = require('zod');

const issueWidgetTokenSchema = z
  .object({
    platform: z.enum(['ANDROID', 'IOS']),
  })
  .strict();

const widgetTasksQuerySchema = z
  .object({
    bucket: z.enum(['new', 'today', 'upcoming']).optional().default('today'),
  })
  .strict();

module.exports = {
  issueWidgetTokenSchema,
  widgetTasksQuerySchema,
};
