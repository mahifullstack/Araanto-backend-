const { CustomerActivity } = require('../../models/CustomerActivity');

async function fetchActivity(customerUserId, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    CustomerActivity.find({ customerUserId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),
    CustomerActivity.countDocuments({ customerUserId }),
  ]);

  return {
    items: docs.map((doc) => ({
      type: 'activity',
      refId: doc._id.toString(),
      title: doc.event,
      status: doc.event,
      date: doc.createdAt,
      changes: doc.changes || [],
    })),
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

module.exports = {
  section: 'activity',
  roles: ['SUPER_ADMIN', 'ADMIN', 'SALES', 'ACCOUNTANT'],
  fetch: fetchActivity,
};
