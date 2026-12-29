const { Complaint } = require('../../models/Complaint');
const User = require('../../models/User');

async function getAssetTicketHistory({ assetId, audience = 'ADMIN', page = 1, limit = 20 }) {
  const skip = (page - 1) * limit;
  const filter = { assetId };

  const [docs, total] = await Promise.all([
    Complaint.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit).lean(),
    Complaint.countDocuments(filter),
  ]);

  const engIds = [
    ...new Set(
      docs
        .flatMap((d) => (d.assignment?.engineers || []).map((e) => e.engineerId?.toString()))
        .filter(Boolean)
    ),
  ];
  const engUsers = engIds.length
    ? await User.find({ _id: { $in: engIds } }).select('name').lean()
    : [];
  const engMap = new Map(engUsers.map((u) => [u._id.toString(), u.name]));

  const items = docs.map((d) => {
    const base = {
      id: d._id.toString(),
      complaintNo: d.complaintNo,
      title: d.title || '',
      status: d.status,
      cycle: d.cycle || 1,
      createdAt: d.createdAt,
      resolvedAt: d.times?.resolvedAt || d.service?.completedAt || null,
      resolutionMs: d.times?.resolutionMs ?? null,
      workSummary: d.service?.workSummary || '',
      closure: d.closure?.closedAt
        ? {
            closedAt: d.closure.closedAt,
            closedByRole: d.closure.closedByRole,
            remarks: d.closure.remarks || '',
          }
        : null,
      engineers: (d.assignment?.engineers || []).map((e) => ({
        name: engMap.get(e.engineerId.toString()) || '',
        isLead: Boolean(e.isLead),
      })),
      closureHistory: d.closureHistory || [],
    };

    if (audience === 'CUSTOMER') {
      // Hide internal priority & reassignment metadata
      return base;
    }

    return {
      ...base,
      priority: d.priority,
    };
  });

  return {
    available: true,
    items,
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

module.exports = {
  getAssetTicketHistory,
};
