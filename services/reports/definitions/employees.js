const { PERMISSIONS } = require('../../../config/constants');
const { AttendanceSession } = require('../../../models/AttendanceSession');
const { Payslip } = require('../../../models/Payslip');

const employeeReports = [
  {
    key: 'employee-attendance',
    title: 'Employee Attendance & Hours Report',
    category: 'EMPLOYEES',
    permissions: [PERMISSIONS.ATTENDANCE_VIEW],
    dateBasis: 'AttendanceSession.workDate (IST)',
    columns: [
      { key: 'workDate', label: 'Date', type: 'text' },
      { key: 'employeeName', label: 'Employee', type: 'text' },
      { key: 'role', label: 'Role', type: 'text' },
      { key: 'state', label: 'State', type: 'text' },
      { key: 'presence', label: 'Presence', type: 'text' },
      { key: 'workedMinutes', label: 'Worked (min)', type: 'duration' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.from || filters.to) {
        q.workDate = {};
        if (filters.from) q.workDate.$gte = filters.from;
        if (filters.to) q.workDate.$lte = filters.to;
      }
      if (filters.employeeId) q.userId = filters.employeeId;
      if (filters.status) q.state = filters.status;

      const [total, docs, agg] = await Promise.all([
        AttendanceSession.countDocuments(q),
        AttendanceSession.find(q)
          .populate('userId', 'name')
          .sort({ workDate: -1, clockInAt: -1 })
          .skip((page - 1) * limit)
          .limit(limit)
          .lean(),
        AttendanceSession.aggregate([
          { $match: q },
          {
            $group: {
              _id: null,
              totalWorkedMinutes: { $sum: { $ifNull: ['$workedMinutes', 0] } },
              incompleteCount: { $sum: { $cond: [{ $eq: ['$state', 'INCOMPLETE'] }, 1, 0] } },
            },
          },
        ]),
      ]);

      return {
        rows: docs.map((d) => ({
          workDate: d.workDate,
          employeeName: d.userId?.name || '',
          role: d.roleSnapshot,
          state: d.state,
          presence: d.clockInPresence || 'UNKNOWN',
          workedMinutes: d.workedMinutes ?? null,
        })),
        total,
        summary: {
          totalSessions: total,
          totalWorkedMinutes: agg[0]?.totalWorkedMinutes || 0,
          incompleteCount: agg[0]?.incompleteCount || 0,
        },
      };
    },
  },
  {
    key: 'payroll-summary',
    title: 'Payroll Summary Report',
    category: 'EMPLOYEES',
    permissions: [PERMISSIONS.PAYROLL_VIEW],
    dateBasis: 'Payslip.month',
    columns: [
      { key: 'month', label: 'Month', type: 'text' },
      { key: 'employeeCode', label: 'Code', type: 'text' },
      { key: 'employeeName', label: 'Name', type: 'text' },
      { key: 'payableDays', label: 'Payable Days', type: 'number' },
      { key: 'grossPaise', label: 'Gross', type: 'money' },
      { key: 'deductionPaise', label: 'Deduction', type: 'money' },
      { key: 'netPaise', label: 'Net', type: 'money' },
      { key: 'paymentStatus', label: 'Status', type: 'text' },
    ],
    async run({ filters, page = 1, limit = 50 }) {
      const q = {};
      if (filters.from) q.month = { $gte: String(filters.from).slice(0, 7) };
      if (filters.to) q.month = { ...(q.month || {}), $lte: String(filters.to).slice(0, 7) };
      if (filters.status) q.paymentStatus = filters.status;

      const [total, docs, agg] = await Promise.all([
        Payslip.countDocuments(q),
        Payslip.find(q).sort({ month: -1 }).skip((page - 1) * limit).limit(limit).lean(),
        Payslip.aggregate([
          { $match: q },
          {
            $group: {
              _id: null,
              grossPaise: { $sum: '$grossPaise' },
              deductionPaise: { $sum: '$deductionPaise' },
              netPaise: { $sum: '$netPaise' },
            },
          },
        ]),
      ]);

      return {
        rows: docs.map((d) => ({
          month: d.month,
          employeeCode: d.snapshot?.employeeCode || '',
          employeeName: d.snapshot?.employeeName || '',
          payableDays: d.days?.payable ?? 0,
          grossPaise: d.grossPaise,
          deductionPaise: d.deductionPaise,
          netPaise: d.netPaise,
          paymentStatus: d.paymentStatus,
        })),
        total,
        summary: {
          grossPaise: agg[0]?.grossPaise || 0,
          deductionPaise: agg[0]?.deductionPaise || 0,
          netPaise: agg[0]?.netPaise || 0,
        },
      };
    },
  },
];

module.exports = employeeReports;
