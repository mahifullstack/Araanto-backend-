const { env } = require('../config/env');
const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds, getIstDateKey, DAY_MS } = require('../utils/dates');
const User = require('../models/User');
const { KraAssignment } = require('../models/KraAssignment');
const {
  listMetrics,
  getProvidersForRole,
  computeAchievement,
} = require('./metrics');

let Complaint = null;
let Feedback = null;
let Sale = null;
let SalesActivity = null;
let CustomerProfile = null;
let AttendanceSession = null;
let RegularisationRequest = null;

try { ({ Complaint } = require('../models/Complaint')); } catch {}
try { ({ Feedback } = require('../models/Feedback')); } catch {}
try { ({ Sale } = require('../models/Sale')); } catch {}
try { ({ SalesActivity } = require('../models/SalesActivity')); } catch {}
try { ({ CustomerProfile } = require('../models/CustomerProfile')); } catch {}
try { ({ AttendanceSession } = require('../models/AttendanceSession')); } catch {}
try { ({ RegularisationRequest } = require('../models/RegularisationRequest')); } catch {}

function getDefaultPeriod() {
  const today = getIstDateKey();
  return {
    from: `${today.slice(0, 7)}-01`,
    to: today,
  };
}

function parseAndValidateRange(from, to) {
  const def = getDefaultPeriod();
  const fromKey = from || def.from;
  const toKey = to || def.to;
  const dateRe = /^\d{4}-\d{2}-\d{2}$/;
  if (!dateRe.test(fromKey) || !dateRe.test(toKey)) {
    throw new AppError('Dates must be YYYY-MM-DD', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (fromKey > toKey) {
    throw new AppError('from date cannot be after to date', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const fromUtc = new Date(`${fromKey}T00:00:00.000Z`);
  const toUtc = new Date(`${toKey}T00:00:00.000Z`);
  const days = Math.floor((toUtc.getTime() - fromUtc.getTime()) / DAY_MS) + 1;
  if (days > env.PERFORMANCE_MAX_RANGE_DAYS) {
    throw new AppError(
      `Date range cannot exceed ${env.PERFORMANCE_MAX_RANGE_DAYS} days`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const fromDate = getIstDayBounds(new Date(`${fromKey}T12:00:00.000Z`)).startOfDay;
  const toDate = getIstDayBounds(new Date(`${toKey}T12:00:00.000Z`)).endOfDay;
  return { fromKey, toKey, fromDate, toDate };
}

/**
 * Computes metric snapshot array for a batch of users sharing a role.
 * Calls each provider ONCE for all userIds (no N+1 queries).
 */
async function computeMetricsForUsers(users, fromKey, toKey, fromDate, toDate, targetsByUser = {}) {
  const byRole = {};
  for (const u of users) {
    const r = u.role;
    if (!byRole[r]) byRole[r] = [];
    byRole[r].push(u);
  }

  const results = {};
  for (const [role, roleUsers] of Object.entries(byRole)) {
    const userIds = roleUsers.map((u) => String(u._id));
    for (const id of userIds) results[id] = [];

    const providers = getProvidersForRole(role);
    for (const p of providers) {
      const available = Boolean(p.available());
      let valuesMap = {};
      if (available) {
        valuesMap = await p.getValues(userIds, fromDate, toDate, fromKey, toKey);
      }

      for (const uid of userIds) {
        const entry = available ? valuesMap[uid] || { value: null, sampleSize: null } : { value: null, sampleSize: null };
        const target = targetsByUser[uid]?.[p.key] ?? null;
        const achievement = available
          ? computeAchievement(entry.value, target, p.betterWhen)
          : null;

        results[uid].push({
          key: p.key,
          label: p.label,
          value: available ? entry.value : null,
          sampleSize: available ? entry.sampleSize ?? null : null,
          unit: p.unit,
          betterWhen: p.betterWhen,
          target,
          achievement,
          available,
          note: p.note || '',
        });
      }
    }
  }

  return results;
}

async function listEmployees(query = {}) {
  const { fromKey, toKey, fromDate, toDate } = parseAndValidateRange(query.from, query.to);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));

  const filter = {
    role: { $in: [ROLES.ENGINEER, ROLES.SALES] },
  };
  if (query.role) filter.role = String(query.role).toUpperCase();
  if (query.search) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
  }

  // Deactivated employees remain visible in past reports
  const [users, total] = await Promise.all([
    User.find(filter)
      .select('name mobile email role status createdAt')
      .sort({ name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    User.countDocuments(filter),
  ]);

  const metricsMap = await computeMetricsForUsers(users, fromKey, toKey, fromDate, toDate);

  const items = users.map((u) => ({
    user: {
      id: String(u._id),
      name: u.name,
      mobile: u.mobile,
      email: u.email,
      role: u.role,
      status: u.status,
    },
    metrics: metricsMap[String(u._id)] || [],
  }));

  return {
    period: { from: fromKey, to: toKey },
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function getEmployeeDetail(userId, query = {}) {
  const { fromKey, toKey, fromDate, toDate } = parseAndValidateRange(query.from, query.to);
  const user = await User.findById(userId)
    .select('name mobile email role status createdAt')
    .lean();
  if (!user) {
    throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const assignment = await KraAssignment.findOne({
    userId,
    periodStart: { $lte: toKey },
    periodEnd: { $gte: fromKey },
  })
    .sort({ periodStart: -1 })
    .lean();

  const targets = {};
  if (assignment) {
    for (const item of assignment.items || []) {
      if (item.metricKey && item.targetValue !== null && item.targetValue !== undefined) {
        targets[item.metricKey] = item.targetValue;
      }
    }
  }

  const metricsMap = await computeMetricsForUsers(
    [user],
    fromKey,
    toKey,
    fromDate,
    toDate,
    { [String(user._id)]: targets }
  );

  return {
    period: { from: fromKey, to: toKey },
    user: {
      id: String(user._id),
      name: user.name,
      mobile: user.mobile,
      email: user.email,
      role: user.role,
      status: user.status,
    },
    assignment,
    metrics: metricsMap[String(user._id)] || [],
  };
}

async function getEmployeeActivity(userId, query = {}) {
  const { fromKey, toKey, fromDate, toDate } = parseAndValidateRange(query.from, query.to);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const type = query.type || 'tasks';

  let items = [];
  let total = 0;

  if (type === 'tasks' && Complaint) {
    const filter = {
      'assignment.engineers.engineerId': userId,
      $or: [
        { 'times.resolvedAt': { $gte: fromDate, $lte: toDate } },
        { 'service.completedAt': { $gte: fromDate, $lte: toDate } },
        { createdAt: { $gte: fromDate, $lte: toDate } },
      ],
    };
    [items, total] = await Promise.all([
      Complaint.find(filter)
        .select('complaintNo title status taskType priority times service createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Complaint.countDocuments(filter),
    ]);
  } else if (type === 'feedback' && Feedback) {
    const filter = { engineerIds: userId, createdAt: { $gte: fromDate, $lte: toDate } };
    [items, total] = await Promise.all([
      Feedback.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Feedback.countDocuments(filter),
    ]);
  } else if (type === 'attendance' && AttendanceSession) {
    const filter = { userId, workDate: { $gte: fromKey, $lte: toKey } };
    [items, total] = await Promise.all([
      AttendanceSession.find(filter)
        .sort({ workDate: -1, clockInAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      AttendanceSession.countDocuments(filter),
    ]);
  } else if (type === 'regularisations' && RegularisationRequest) {
    const filter = { userId, workDate: { $gte: fromKey, $lte: toKey } };
    [items, total] = await Promise.all([
      RegularisationRequest.find(filter)
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      RegularisationRequest.countDocuments(filter),
    ]);
  } else if (type === 'sales' && Sale) {
    const filter = {
      salesPersonId: userId,
      status: { $in: ['SUBMITTED', 'REVIEWED'] },
      saleDate: { $gte: fromDate, $lte: toDate },
    };
    [items, total] = await Promise.all([
      Sale.find(filter)
        .select('saleNo saleDate totalPaise status customerId')
        .sort({ saleDate: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      Sale.countDocuments(filter),
    ]);
  } else if (type === 'salesActivities' && SalesActivity) {
    const filter = {
      salesPersonId: userId,
      isDeleted: false,
      activityAt: { $gte: fromDate, $lte: toDate },
    };
    [items, total] = await Promise.all([
      SalesActivity.find(filter)
        .sort({ activityAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      SalesActivity.countDocuments(filter),
    ]);
  } else if (type === 'customers' && CustomerProfile) {
    const filter = {
      createdBy: userId,
      createdAt: { $gte: fromDate, $lte: toDate },
    };
    [items, total] = await Promise.all([
      CustomerProfile.find(filter)
        .select('userId companyName contactPerson customerType createdAt')
        .sort({ createdAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit)
        .lean(),
      CustomerProfile.countDocuments(filter),
    ]);
  }

  return {
    type,
    period: { from: fromKey, to: toKey },
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

module.exports = {
  listMetrics,
  parseAndValidateRange,
  computeMetricsForUsers,
  listEmployees,
  getEmployeeDetail,
  getEmployeeActivity,
};
