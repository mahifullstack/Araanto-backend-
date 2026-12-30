const { PERMISSIONS } = require('../../../config/constants');
const { Complaint } = require('../../../models/Complaint');
const { Feedback } = require('../../../models/Feedback');

const taskReports = [
  {
    key: 'tasks-summary',
    title: 'Tasks & Complaints Status Report',
    category: 'TASKS',
    permissions: [PERMISSIONS.COMPLAINT_VIEW],
    dateBasis: 'Complaint.createdAt (IST)',
    columns: [
      { key: 'complaintNo', label: 'Number', type: 'text' },
      { key: 'taskType', label: 'Type', type: 'text' },
      { key: 'title', label: 'Title', type: 'text' },
      { key: 'status', label: 'Status', type: 'text' },
      { key: 'priority', label: 'Priority', type: 'text' },
      { key: 'cycle', label: 'Cycle', type: 'number' },
      { key: 'area', label: 'Area', type: 'text' },
      { key: 'createdAt', label: 'Created At', type: 'date' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.dateRange) {
        q.createdAt = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      if (filters.status) q.status = filters.status;
      if (filters.categoryId) q.serviceCategoryId = filters.categoryId;
      if (filters.area) q['location.area'] = new RegExp(filters.area, 'i');
      if (filters.customerId) q.customerId = filters.customerId;
      if (filters.employeeId) q['assignment.engineers.engineerId'] = filters.employeeId;

      const [total, docs, byStatus] = await Promise.all([
        Complaint.countDocuments(q),
        Complaint.find(q)
          .select('complaintNo taskType title status priority cycle location.area createdAt')
          .sort({ createdAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        Complaint.aggregate([
          { $match: q },
          { $group: { _id: '$status', count: { $sum: 1 } } },
        ]),
      ]);

      const statusCounts = {};
      for (const s of byStatus) statusCounts[s._id] = s.count;

      return {
        rows: docs.map((d) => ({
          complaintNo: d.complaintNo,
          taskType: d.taskType || 'COMPLAINT',
          title: d.title || '',
          status: d.status,
          priority: d.priority,
          cycle: d.cycle || 1,
          area: d.location?.area || '',
          createdAt: d.createdAt,
        })),
        total,
        summary: { total, statusCounts },
      };
    },
  },
  {
    key: 'feedback-summary',
    title: 'Customer Feedback & Ratings Report',
    category: 'TASKS',
    permissions: [PERMISSIONS.FEEDBACK_VIEW],
    dateBasis: 'Feedback.createdAt (IST)',
    columns: [
      { key: 'rating', label: 'Rating', type: 'number' },
      { key: 'remarks', label: 'Remarks', type: 'text' },
      { key: 'cycle', label: 'Cycle', type: 'number' },
      { key: 'createdAt', label: 'Created At', type: 'date' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.dateRange) {
        q.createdAt = { $gte: filters.dateRange.start, $lte: filters.dateRange.end };
      }
      const [total, docs, agg] = await Promise.all([
        Feedback.countDocuments(q),
        Feedback.find(q).sort({ createdAt: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Feedback.aggregate([
          { $match: q },
          { $group: { _id: null, avgRating: { $avg: '$rating' }, count: { $sum: 1 } } },
        ]),
      ]);
      return {
        rows: docs.map((d) => ({
          rating: d.rating,
          remarks: d.remarks || '',
          cycle: d.cycle,
          createdAt: d.createdAt,
        })),
        total,
        summary: {
          count: agg[0]?.count || 0,
          avgRating: agg[0] ? Math.round(agg[0].avgRating * 100) / 100 : null,
        },
      };
    },
  },
];

module.exports = taskReports;
