const { ROLES } = require('../../config/constants');
const { Document } = require('../../models/Document');

module.exports = {
  section: 'documents',
  roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT],
  async fetch(customerId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { customerId };
    const [docs, total] = await Promise.all([
      Document.find(filter).sort({ documentDate: -1, createdAt: -1 }).skip(skip).limit(limit).lean(),
      Document.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => ({
        id: d._id.toString(),
        documentNo: d.documentNo,
        category: d.category,
        title: d.title,
        status: d.status,
        visibleToCustomer: Boolean(d.visibleToCustomer),
        documentDate: d.documentDate,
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
