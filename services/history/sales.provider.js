const { Sale, SALE_STATUS } = require('../../models/Sale');
const { ROLES, PERMISSIONS } = require('../../config/constants');

async function fetchSalesHistory(customerUserId, page = 1, limit = 20, requester) {
  const filter = {
    customerId: customerUserId,
    status: { $in: [SALE_STATUS.SUBMITTED, SALE_STATUS.RETURNED, SALE_STATUS.REVIEWED] },
  };

  const canViewAll =
    requester.role === ROLES.SUPER_ADMIN ||
    (Array.isArray(requester.permissions) &&
      (requester.permissions.includes(PERMISSIONS.SALES_VIEW) ||
        requester.permissions.includes(PERMISSIONS.SALES_MANAGE)));

  if (!canViewAll && requester.role === ROLES.SALES) {
    filter.salesPersonId = requester.id;
  }

  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Sale.find(filter).sort({ saleDate: -1 }).skip(skip).limit(limit).lean(),
    Sale.countDocuments(filter),
  ]);

  return {
    items: docs.map((doc) => ({
      type: 'sales',
      refId: doc.saleNo,
      title: `Sale ${doc.saleNo} (${doc.totalPaise} paise)`,
      status: doc.status,
      date: doc.saleDate,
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
  section: 'sales',
  roles: ['SUPER_ADMIN', 'ADMIN', 'SALES', 'ACCOUNTANT'],
  fetch: fetchSalesHistory,
};
