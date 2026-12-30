const { env } = require('../config/env');
const { getIstDateKey } = require('../utils/dates');
const { sendSuccess } = require('../utils/response');

function getNow(_req, res) {
  const now = new Date();
  return sendSuccess(res, {
    message: 'Server time fetched',
    data: {
      serverTimeUtc: now.toISOString(),
      timezone: env.APP_TIMEZONE,
      istDate: getIstDateKey(now),
      epochMs: now.getTime(),
    },
  });
}

module.exports = { getNow };
