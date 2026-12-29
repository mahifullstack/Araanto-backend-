const { Complaint, COMPLAINT_STATUS } = require('../../models/Complaint');

async function fetchServiceHistory(customerUserId, page = 1, limit = 20) {
  const skip = (page - 1) * limit;
  const filter = {
    customerId: customerUserId,
    status: {
      $in: [
        COMPLAINT_STATUS.ASSIGNED,
        COMPLAINT_STATUS.IN_PROGRESS,
        COMPLAINT_STATUS.COMPLETED,
        COMPLAINT_STATUS.CLOSED,
      ],
    },
  };

  const [docs, total] = await Promise.all([
    Complaint.find(filter)
      .sort({ updatedAt: -1 })
      .skip(skip)
      .limit(limit)
      .select('complaintNo status assignment.scheduledStart service.completedAt updatedAt')
      .lean(),
    Complaint.countDocuments(filter),
  ]);

  return {
    items: docs.map((doc) => ({
      type: 'service',
      refId: doc.complaintNo,
      title: `Service for ${doc.complaintNo}`,
      status: doc.status,
      date: doc.service?.completedAt || doc.assignment?.scheduledStart || doc.updatedAt,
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
  section: 'service',
  roles: ['SUPER_ADMIN', 'ADMIN'],
  fetch: fetchServiceHistory,
};
