const { ROLES } = require('../../config/constants');
const { Payment } = require('../../models/Payment');

module.exports = {
  section: 'payments',
  roles: [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ACCOUNTANT],
  async fetch(customerId, page = 1, limit = 20) {
    const skip = (page - 1) * limit;
    const filter = { customerId };
    const [docs, total] = await Promise.all([
      Payment.find(filter).sort({ paymentDate: -1 }).skip(skip).limit(limit).lean(),
      Payment.countDocuments(filter),
    ]);

    return {
      items: docs.map((d) => ({
        id: d._id.toString(),
        receiptNo: d.receiptNo,
        paymentDate: d.paymentDate,
        amountPaise: d.amountPaise,
        mode: d.mode,
        status: d.status,
      })),
      meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
    };
  },
};
