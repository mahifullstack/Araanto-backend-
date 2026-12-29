const cron = require('node-cron');
const { env } = require('../../config/env');
const { logger } = require('../../config/logger');
const { processDueReminders } = require('../reminder.service');

let reminderTask = null;

function startReminderJob() {
  if (!env.REMINDERS_ENABLED) {
    logger.info('Reminder scheduler disabled (REMINDERS_ENABLED=false)');
    return null;
  }
  if (reminderTask) return reminderTask;

  reminderTask = cron.schedule('* * * * *', async () => {
    try {
      const result = await processDueReminders(new Date());
      if (result.processed > 0) {
        logger.info('Processed due reminders', result);
      }
    } catch (err) {
      logger.error('Reminder scheduler tick failed', { error: err });
    }
  });

  logger.info('Reminder scheduler started (every minute)');
  return reminderTask;
}

module.exports = {
  startReminderJob,
};
