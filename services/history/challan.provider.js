const { ROLES } = require('../../config/constants');
const { Challan } = require('../../models/Challan');

module.exports = {
  section: 'challans',
  roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT],
  async fetch(customerId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { customerId };
    const [docs, total] = await Promise.all([
      Challan.find(filter).sort({ challanDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Challan.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => ({
        id: d._id.toString(),
        challanNo: d.challanNo || null,
        financialYear: d.financialYear,
        transactionType: d.transactionType,
        challanDate: d.challanDate,
        status: d.status,
        itemCount: Array.isArray(d.items) ? d.items.length : 0,
        releasedToCustomer: Boolean(d.releasedToCustomer),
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
