const { env } = require('../config/env');
const { ERROR_CODES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDateKey, DAY_MS } = require('../utils/dates');
const { toCsvBuffer } = require('../utils/spreadsheet');
const User = require('../models/User');
const { AttendanceSession } = require('../models/AttendanceSession');
const { RegularisationRequest } = require('../models/RegularisationRequest');
const { computeSessionMinutes } = require('./workingHours.service');

let Employee = null;
let EmployeeLastLocation = null;
let DutySession = null;

try {
  ({ Employee } = require('../models/Employee'));
} catch {
  Employee = null;
}
try {
  ({ EmployeeLastLocation } = require('../models/EmployeeLastLocation'));
  ({ DutySession } = require('../models/DutySession'));
} catch {
  EmployeeLastLocation = null;
  DutySession = null;
}

function assertNotFutureDate(dateKey, now = new Date()) {
  const today = getIstDateKey(now);
  if (dateKey > today) {
    throw new AppError('Date cannot be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }
}

function getPeriodBounds(period, dateKey) {
  const target = dateKey || getIstDateKey();
  assertNotFutureDate(target);

  if (period === 'day') {
    return { from: target, to: target };
  }
  if (period === 'month') {
    const [y, m] = target.split('-').map(Number);
    const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
    return {
      from: `${target.slice(0, 7)}-01`,
      to: `${target.slice(0, 7)}-${String(days).padStart(2, '0')}`,
    };
  }
  // week (IST, starting on env.WEEK_STARTS_ON, default 1 = Monday)
  const [y, m, d] = target.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  const dow = dt.getUTCDay();
  const startDow = env.WEEK_STARTS_ON ?? 1;
  const diff = (dow - startDow + 7) % 7;
  const weekStart = new Date(dt.getTime() - diff * DAY_MS);
  const weekEnd = new Date(weekStart.getTime() + 6 * DAY_MS);
  return {
    from: weekStart.toISOString().slice(0, 10),
    to: weekEnd.toISOString().slice(0, 10),
  };
}

async function buildBoardRows(query = {}, now = new Date()) {
  const today = getIstDateKey(now);
  const date = query.date || today;
  assertNotFutureDate(date, now);
  const isToday = date === today;

  if (query.departmentId && !Employee) {
    throw new AppError('Department filter requires Module 4.24', 403, ERROR_CODES.FEATURE_DISABLED);
  }

  const userFilter = {
    role: { $in: env.attendanceRoles },
    status: USER_STATUS.ACTIVE,
  };
  if (query.role) userFilter.role = query.role;
  if (query.userId) userFilter._id = query.userId;
  if (query.search) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    userFilter.$or = [{ name: rx }, { mobile: rx }, { email: rx }];
  }

  const users = await User.find(userFilter).select('name mobile role').sort({ name: 1 }).lean();
  const userIds = users.map((u) => u._id);

  // Batched queries — zero N+1
  const [empProfiles, sessions, lastLocations, activeDuties] = await Promise.all([
    Employee
      ? Employee.find({ userId: { $in: userIds } })
          .populate('departmentId', 'name')
          .select('userId employeeCode departmentId workLocation baseLocation')
          .lean()
      : Promise.resolve([]),
    AttendanceSession.find({
      userId: { $in: userIds },
      $or: [{ workDate: date }, ...(isToday ? [{ state: 'OPEN' }] : [])],
    })
      .sort({ clockInAt: 1 })
      .lean(),
    isToday && EmployeeLastLocation
      ? EmployeeLastLocation.find({ userId: { $in: userIds } }).lean()
      : Promise.resolve([]),
    isToday && DutySession
      ? DutySession.find({ userId: { $in: userIds }, endedAt: null }).select('userId').lean()
      : Promise.resolve([]),
  ]);

  const empMap = new Map(empProfiles.map((e) => [String(e.userId), e]));
  const locMap = new Map(lastLocations.map((l) => [String(l.userId), l]));
  const dutySet = new Set(activeDuties.map((d) => String(d.userId)));

  const sessionsByUser = new Map();
  for (const s of sessions) {
    const k = String(s.userId);
    if (!sessionsByUser.has(k)) sessionsByUser.set(k, []);
    sessionsByUser.get(k).push(s);
  }

  const staleMs = env.LOCATION_STALE_MINUTES * 60 * 1000;
  let rows = [];

  for (const u of users) {
    const uid = String(u._id);
    const emp = empMap.get(uid) || null;
    if (query.departmentId && (!emp?.departmentId || String(emp.departmentId._id) !== String(query.departmentId))) {
      continue;
    }
    const area = emp?.baseLocation || emp?.workLocation || null;
    if (query.area && (!area || !area.toLowerCase().includes(String(query.area).toLowerCase()))) {
      continue;
    }

    const userSessions = sessionsByUser.get(uid) || [];
    const openSession = userSessions.find((s) => s.state === 'OPEN') || null;
    const latestSession = openSession || userSessions[userSessions.length - 1] || null;

    let workedMinutes = 0;
    let approvalPending = false;
    for (const s of userSessions) {
      if (s.state === 'OPEN') workedMinutes += computeSessionMinutes(s.clockInAt, now) || 0;
      else workedMinutes += s.workedMinutes ?? (s.clockOutAt ? computeSessionMinutes(s.clockInAt, s.clockOutAt) : 0);
      if (s.clockInApproval?.status === 'PENDING' || s.clockOutApproval?.status === 'PENDING') {
        approvalPending = true;
      }
    }

    let presence = 'NOT_CLOCKED_IN';
    if (openSession) {
      presence = openSession.clockInPresence || 'UNKNOWN';
    } else if (userSessions.length > 0) {
      presence = 'CLOCKED_OUT';
    }

    if (query.presence && presence !== query.presence) continue;

    let lastLocationAt = null;
    let locationStatus = null;
    if (isToday && EmployeeLastLocation) {
      const loc = locMap.get(uid);
      lastLocationAt = loc?.capturedAt || null;
      if (dutySet.has(uid)) {
        locationStatus =
          loc?.capturedAt && now.getTime() - new Date(loc.capturedAt).getTime() <= staleMs
            ? 'ON_DUTY_LIVE'
            : 'ON_DUTY_STALE';
      } else {
        locationStatus = 'OFF_DUTY';
      }
    }

    rows.push({
      userId: uid,
      name: u.name,
      employeeCode: emp?.employeeCode || null,
      role: u.role,
      department: emp?.departmentId ? { id: String(emp.departmentId._id), name: emp.departmentId.name } : null,
      area,
      presence,
      clockInAt: openSession?.clockInAt || userSessions[0]?.clockInAt || null,
      clockOutAt: !openSession ? latestSession?.clockOutAt || null : null,
      lastAttendanceAt: latestSession?.clockOutAt || latestSession?.clockInAt || null,
      lastLocationAt,
      locationStatus,
      workedMinutes,
      approvalPending,
    });
  }

  return { date, isToday, rows };
}

function computeTotals(rows) {
  const byPresence = {
    IN_OFFICE: 0,
    ON_FIELD: 0,
    UNKNOWN: 0,
    CLOCKED_OUT: 0,
    NOT_CLOCKED_IN: 0,
  };
  const byRole = {};
  for (const r of rows) {
    byPresence[r.presence] = (byPresence[r.presence] || 0) + 1;
    byRole[r.role] = (byRole[r.role] || 0) + 1;
  }
  return { total: rows.length, byPresence, byRole };
}

async function getBoard(query = {}, now = new Date()) {
  const { date, isToday, rows } = await buildBoardRows(query, now);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));
  const total = rows.length;
  const items = rows.slice((page - 1) * limit, page * limit);

  return {
    date,
    isToday,
    totals: computeTotals(rows),
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function getTotals(query = {}, now = new Date()) {
  const { date, isToday, rows } = await buildBoardRows(query, now);
  return { date, isToday, ...computeTotals(rows) };
}

async function getHourSummaries(query = {}, now = new Date()) {
  const period = query.period || 'day';
  const { from, to } = getPeriodBounds(period, query.date);

  const userFilter = {
    role: { $in: env.attendanceRoles },
    status: USER_STATUS.ACTIVE,
  };
  if (query.role) userFilter.role = query.role;
  if (query.userId) userFilter._id = query.userId;

  const users = await User.find(userFilter).select('name role').sort({ name: 1 }).lean();
  const userIds = users.map((u) => u._id);

  const [empProfiles, sessions, regs] = await Promise.all([
    Employee
      ? Employee.find({ userId: { $in: userIds } })
          .populate('departmentId', 'name')
          .select('userId employeeCode departmentId')
          .lean()
      : Promise.resolve([]),
    AttendanceSession.find({
      userId: { $in: userIds },
      workDate: { $gte: from, $lte: to },
    }).lean(),
    RegularisationRequest.find({
      userId: { $in: userIds },
      workDate: { $gte: from, $lte: to },
      status: 'APPROVED',
    })
      .select('userId')
      .lean(),
  ]);

  const empMap = new Map(empProfiles.map((e) => [String(e.userId), e]));
  const sessionsByUser = new Map();
  for (const s of sessions) {
    const k = String(s.userId);
    if (!sessionsByUser.has(k)) sessionsByUser.set(k, []);
    sessionsByUser.get(k).push(s);
  }
  const regsByUser = new Map();
  for (const r of regs) {
    const k = String(r.userId);
    regsByUser.set(k, (regsByUser.get(k) || 0) + 1);
  }

  const byRole = {};
  const byDepartment = {};
  const items = [];

  for (const u of users) {
    const uid = String(u._id);
    const emp = empMap.get(uid) || null;
    if (query.departmentId && (!emp?.departmentId || String(emp.departmentId._id) !== String(query.departmentId))) {
      continue;
    }

    const userSessions = sessionsByUser.get(uid) || [];
    const daysPresent = new Set();
    let workedMinutes = 0;
    let approvedMinutes = 0;
    let incompleteSessions = 0;

    for (const s of userSessions) {
      const mins =
        s.state === 'OPEN'
          ? computeSessionMinutes(s.clockInAt, now) || 0
          : s.workedMinutes ?? (s.clockOutAt ? computeSessionMinutes(s.clockInAt, s.clockOutAt) : 0);
      workedMinutes += mins;

      const isApproved =
        ['CLOSED', 'REGULARISED'].includes(s.state) &&
        ['NOT_REQUIRED', 'APPROVED'].includes(s.clockInApproval?.status) &&
        ['NOT_REQUIRED', 'APPROVED'].includes(s.clockOutApproval?.status);
      if (isApproved) {
        approvedMinutes += mins;
        daysPresent.add(s.workDate);
      }
      if (s.state === 'INCOMPLETE') incompleteSessions += 1;
    }

    const regularisations = regsByUser.get(uid) || 0;
    const deptName = emp?.departmentId?.name || 'Unassigned';

    const row = {
      userId: uid,
      name: u.name,
      employeeCode: emp?.employeeCode || null,
      role: u.role,
      department: deptName,
      daysPresent: daysPresent.size,
      workedMinutes,
      approvedMinutes,
      incompleteSessions,
      regularisations,
    };
    items.push(row);

    byRole[u.role] = (byRole[u.role] || 0) + workedMinutes;
    byDepartment[deptName] = (byDepartment[deptName] || 0) + workedMinutes;
  }

  return { period, from, to, items, totals: { byRole, byDepartment } };
}

async function exportHoursCsv(query = {}, now = new Date()) {
  const data = await getHourSummaries(query, now);
  const columns = [
    'employeeCode',
    'name',
    'role',
    'department',
    'daysPresent',
    'workedMinutes',
    'approvedMinutes',
    'incompleteSessions',
    'regularisations',
  ];
  return toCsvBuffer(columns, data.items);
}

module.exports = {
  getPeriodBounds,
  getBoard,
  getTotals,
  getHourSummaries,
  exportHoursCsv,
};
