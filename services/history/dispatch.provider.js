const { ROLES } = require('../../config/constants');
const { Dispatch } = require('../../models/Dispatch');

module.exports = {
  section: 'dispatches',
  roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT],
  async fetch(customerId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { customerId };
    const [docs, total] = await Promise.all([
      Dispatch.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Dispatch.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => ({
        id: d._id.toString(),
        dispatchNo: d.dispatchNo,
        challanId: d.challanId ? d.challanId.toString() : null,
        challanNo: d.challanNo || '',
        mode: d.mode,
        status: d.status,
        trackingNo: d.trackingNo || '',
        dispatchedAt: d.dispatchedAt,
        deliveredAt: d.deliveredAt,
        returnedAt: d.returnedAt,
        createdAt: d.createdAt,
      })),
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit) || 1,
      },
    };
  },
};
