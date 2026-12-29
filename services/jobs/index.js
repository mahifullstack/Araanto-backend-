const { startReminderJob } = require('./reminder.job');

function startBackgroundJobs() {
  startReminderJob();
}

module.exports = {
  startBackgroundJobs,
};
