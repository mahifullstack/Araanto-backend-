const { Complaint } = require('../../models/Complaint');

async function fetchComplaintsHistory(customerUserId, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const [docs, total] = await Promise.all([
    Complaint.find({ customerId: customerUserId })
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('complaintNo title status createdAt')
      .lean(),
    Complaint.countDocuments({ customerId: customerUserId }),
  ]);

  return {
    items: docs.map((doc) => ({
      type: 'complaints',
      refId: doc.complaintNo,
      title: doc.title || `Complaint ${doc.complaintNo}`,
      status: doc.status,
      date: doc.createdAt,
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
  section: 'complaints',
  roles: ['SUPER_ADMIN', 'ADMIN'],
  fetch: fetchComplaintsHistory,
};
