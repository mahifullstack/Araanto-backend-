const { ROLES } = require('../../config/constants');
const { Repair } = require('../../models/Repair');

module.exports = {
  section: 'repairs',
  roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT],
  async fetch(customerId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { customerId };
    const [docs, total] = await Promise.all([
      Repair.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
      Repair.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => ({
        id: d._id.toString(),
        repairNo: d.repairNo,
        itemName: d.itemName,
        status: d.status,
        repairDate: d.repairDate,
        locationType: d.currentLocation?.type || 'CUSTOMER_SITE',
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
