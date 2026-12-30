const mongoose = require('mongoose');
const { ROLES } = require('../../config/constants');

let Feedback = null;
try {
  ({ Feedback } = require('../../models/Feedback'));
} catch {
  Feedback = null;
}

const feedbackMetrics = [
  {
    key: 'avgFeedbackRating',
    label: 'Avg Feedback Rating',
    unit: 'rating',
    appliesToRoles: [ROLES.ENGINEER],
    betterWhen: 'HIGHER',
    note: 'Customer ratings (1–5) on tickets where the engineer was on the team',
    available: () => Boolean(Feedback),
    async getValues(userIds, fromDate, toDate) {
      if (!Feedback) return {};
      const objIds = userIds.map((id) => new mongoose.Types.ObjectId(String(id)));
      const out = {};
      for (const id of userIds) out[String(id)] = { value: null, sampleSize: 0 };

      const rows = await Feedback.aggregate([
        {
          $match: {
            createdAt: { $gte: fromDate, $lte: toDate },
            engineerIds: { $in: objIds },
          },
        },
        { $unwind: '$engineerIds' },
        { $match: { engineerIds: { $in: objIds } } },
        {
          $group: {
            _id: '$engineerIds',
            avgRating: { $avg: '$rating' },
            count: { $sum: 1 },
          },
        },
      ]);

      for (const r of rows) {
        const id = String(r._id);
        if (out[id]) {
          out[id] = {
            value: Math.round(r.avgRating * 100) / 100,
            sampleSize: r.count,
          };
        }
      }
      return out;
    },
  },
];

module.exports = feedbackMetrics;
