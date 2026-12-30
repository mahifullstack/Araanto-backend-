const { PERMISSIONS } = require('../../../config/constants');
const { Repair } = require('../../../models/Repair');

const repairReports = [
  {
    key: 'repairs-summary',
    title: 'Repairs & Maintenance Summary',
    category: 'REPAIRS',
    permissions: [PERMISSIONS.REPAIR_VIEW],
    dateBasis: 'Repair.createdAt (IST)',
    columns: [
      { key: 'repairNo', label: 'Repair No', type: 'text' },
      { key: 'itemName', label: 'Item', type: 'text' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'createdAt', label: 'Created At', type: 'date' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.dateRange) {
        q.createdAt = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      if (filters.status) q.status = filters.status;
      if (filters.categoryId) q.categoryId = filters.categoryId;

      const [total, docs, byStatus] = await Promise.all([
        Repair.countDocuments(q),
        Repair.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Repair.aggregate([{ $match: q }, { $group: { _id: '$status', count: { $sum: 1 } } }]),
      ]);

      const statusCounts = {};
      for (const s of byStatus) statusCounts[s._id] = s.count;

      return {
        rows: docs.map((d) => ({
          repairNo: d.repairNo || '',
          itemName: d.itemName || d.title || '',
          status: d.status,
          createdAt: d.createdAt,
        })),
        total,
        summary: { total, statusCounts },
      };
    },
  },
];

module.exports = repairReports;
