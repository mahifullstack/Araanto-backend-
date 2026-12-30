const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ROLES, PERMISSIONS } = require('../config/constants');
const { getIstDateKey, getIstDayBounds } = require('../utils/dates');
const User = require('../models/User');
const { Complaint } = require('../models/Complaint');
const { AttendanceSession } = require('../models/AttendanceSession');
const { Repair } = require('../models/Repair');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { Payment } = require('../models/Payment');

function canSee(user, perm) {
  if (user.role === ROLES.SUPER_ADMIN) return true;
  return (user.permissions || []).includes(perm);
}

async function safeCard(key, reportKey, fn) {
  try {
    const value = await fn();
    return { key, value, asOf: new Date().toISOString(), reportKey, error: false };
  } catch {
    return { key, value: null, asOf: new Date().toISOString(), reportKey, error: true };
  }
}

const getSummary = asyncHandler(async (req, res) => {
  const now = new Date();
  const todayKey = getIstDateKey(now);
  const { startOfDay, endOfDay } = getIstDayBounds(now);
  const tasks = [];

  if (canSee(req.user, PERMISSIONS.CUSTOMER_VIEW)) {
    tasks.push(
      safeCard('totalCustomers', 'customers-summary', () => User.countDocuments({ role: 'CUSTOMER' })),
      safeCard('newCustomersToday', 'customers-summary', () =>
        User.countDocuments({ role: 'CUSTOMER', createdAt: { $gte: startOfDay, $lte: endOfDay } })
      )
    );
  }

  if (canSee(req.user, PERMISSIONS.COMPLAINT_VIEW)) {
    tasks.push(
      safeCard('complaintsPending', 'tasks-summary', () =>
        Complaint.countDocuments({ status: { $in: ['NEW', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] } })
      ),
      safeCard('overdueTasks', 'tasks-summary', () =>
        Complaint.countDocuments({
          status: { $in: ['ASSIGNED', 'IN_PROGRESS'] },
          'assignment.scheduledStart': { $lt: now },
        })
      )
    );
  }

  if (canSee(req.user, PERMISSIONS.ATTENDANCE_VIEW)) {
    tasks.push(
      safeCard('presentToday', 'employee-attendance', () =>
        AttendanceSession.countDocuments({ workDate: todayKey })
      ),
      safeCard('inOfficeNow', 'employee-attendance', () =>
        AttendanceSession.countDocuments({ workDate: todayKey, state: 'OPEN', clockInPresence: 'IN_OFFICE' })
      ),
      safeCard('onFieldNow', 'employee-attendance', () =>
        AttendanceSession.countDocuments({ workDate: todayKey, state: 'OPEN', clockInPresence: 'ON_FIELD' })
      )
    );
  }

  if (canSee(req.user, PERMISSIONS.REPAIR_VIEW)) {
    tasks.push(
      safeCard('openRepairs', 'repairs-summary', () =>
        Repair.countDocuments({ status: { $nin: ['DELIVERED', 'RETURNED', 'CANCELLED', 'CLOSED'] } })
      )
    );
  }

  if (canSee(req.user, PERMISSIONS.FINANCE_VIEW)) {
    tasks.push(
      safeCard('collectionsTodayPaise', 'collections-by-mode', async () => {
        const agg = await Payment.aggregate([
          { $match: { status: 'RECORDED', paymentDate: { $gte: startOfDay, $lte: endOfDay } } },
          { $group: { _id: null, total: { $sum: '$amountPaise' } } },
        ]);
        return agg[0]?.total || 0;
      }),
      safeCard('outstandingPaise', 'revenue-invoices', async () => {
        const agg = await Invoice.aggregate([
          { $match: { status: INVOICE_STATUS.ISSUED } },
          {
            $group: {
              _id: null,
              bal: { $sum: { $max: [0, { $subtract: ['$totalPaise', { $add: ['$paidPaise', '$creditedPaise'] }] }] } },
            },
          },
        ]);
        return agg[0]?.bal || 0;
      })
    );
  }

  const cards = await Promise.all(tasks);
  return sendSuccess(res, { message: 'Dashboard summary fetched', data: { cards } });
});

module.exports = { getSummary };
