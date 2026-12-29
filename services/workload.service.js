const mongoose = require('mongoose');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/money');
const { escapeRegex } = require('../utils/text');
const User = require('../models/User');
const EngineerProfile = require('../models/EngineerProfile');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');

const PENDING_STATUSES = [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS];
const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;

function toIstDateString(date) {
  return new Date(date.getTime() + IST_OFFSET_MS).toISOString().slice(0, 10);
}

async function getWorkloadMap(engineerIds = null) {
  const { startOfDay, endOfDay } = getIstDayBounds(new Date());
  const match = { status: { $in: PENDING_STATUSES } };
  if (engineerIds) {
    match['assignment.engineers.engineerId'] = {
      $in: engineerIds.map((id) => new mongoose.Types.ObjectId(id)),
    };
  }

  const rows = await Complaint.aggregate([
    { $match: match },
    { $unwind: '$assignment.engineers' },
    ...(engineerIds
      ? [
          {
            $match: {
              'assignment.engineers.engineerId': {
                $in: engineerIds.map((id) => new mongoose.Types.ObjectId(id)),
              },
            },
          },
        ]
      : []),
    {
      $group: {
        _id: '$assignment.engineers.engineerId',
        pendingCount: { $sum: 1 },
        todayCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $gte: ['$assignment.scheduledStart', startOfDay] },
                  { $lte: ['$assignment.scheduledStart', endOfDay] },
                ],
              },
              1,
              0,
            ],
          },
        },
        overdueCount: {
          $sum: {
            $cond: [
              {
                $and: [
                  { $ne: ['$assignment.scheduledStart', null] },
                  { $lt: ['$assignment.scheduledStart', startOfDay] },
                ],
              },
              1,
              0,
            ],
          },
        },
        unscheduledCount: {
          $sum: {
            $cond: [{ $eq: ['$assignment.scheduledStart', null] }, 1, 0],
          },
        },
      },
    },
  ]);

  const map = new Map();
  for (const r of rows) {
    map.set(r._id.toString(), {
      pendingCount: r.pendingCount,
      todayCount: r.todayCount,
      overdueCount: r.overdueCount,
      unscheduledCount: r.unscheduledCount,
    });
  }
  return map;
}

function emptyWorkload() {
  return {
    pendingCount: 0,
    todayCount: 0,
    overdueCount: 0,
    unscheduledCount: 0,
  };
}

async function listEngineers({ query = {} }) {
  const { search, area, city, skill, sort = 'workload' } = query;
  const userFilter = { role: ROLES.ENGINEER, status: USER_STATUS.ACTIVE };
  if (search) {
    const regex = new RegExp(escapeRegex(search), 'i');
    userFilter.$or = [{ name: regex }, { mobile: regex }];
  }

  const users = await User.find(userFilter).select('name mobile status').lean();
  const ids = users.map((u) => u._id);

  const [profiles, workloadMap] = await Promise.all([
    EngineerProfile.find({ userId: { $in: ids } }).lean(),
    getWorkloadMap(ids),
  ]);
  const profileMap = new Map(profiles.map((p) => [p.userId.toString(), p]));

  let list = users.map((u) => {
    const idStr = u._id.toString();
    const prof = profileMap.get(idStr);
    const wl = workloadMap.get(idStr) || emptyWorkload();
    return {
      id: idStr,
      name: u.name,
      mobile: u.mobile,
      status: u.status,
      area: prof?.area || '',
      city: prof?.city || '',
      skills: prof?.skills || [],
      ...wl,
    };
  });

  if (area) {
    const areaRe = new RegExp(`^${escapeRegex(area)}$`, 'i');
    list = list.filter((e) => areaRe.test(e.area));
  }
  if (city) {
    const cityRe = new RegExp(`^${escapeRegex(city)}$`, 'i');
    list = list.filter((e) => cityRe.test(e.city));
  }
  if (skill) {
    const skillLower = skill.toLowerCase();
    list = list.filter((e) => e.skills.some((s) => s.toLowerCase() === skillLower));
  }

  if (sort === 'name') {
    list.sort((a, b) => a.name.localeCompare(b.name));
  } else {
    list.sort((a, b) => a.pendingCount - b.pendingCount || a.name.localeCompare(b.name));
  }

  return list;
}

async function upsertEngineerProfile(engineerId, payload) {
  const user = await User.findOne({ _id: engineerId, role: ROLES.ENGINEER });
  if (!user) {
    throw new AppError('Engineer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const updateSet = {};
  if (payload.area !== undefined) updateSet.area = payload.area;
  if (payload.city !== undefined) updateSet.city = payload.city;
  if (payload.skills !== undefined) updateSet.skills = [...new Set(payload.skills)];

  return EngineerProfile.findOneAndUpdate(
    { userId: user._id },
    { $set: updateSet },
    { new: true, upsert: true, setDefaultsOnInsert: true }
  );
}

async function getEngineerWorkload(engineerId) {
  const user = await User.findOne({ _id: engineerId, role: ROLES.ENGINEER });
  if (!user) {
    throw new AppError('Engineer not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const map = await getWorkloadMap([user._id]);
  return {
    engineerId: user.id,
    name: user.name,
    ...(map.get(user.id) || emptyWorkload()),
  };
}

async function getEngineerCalendar(engineerId, fromStr, toStr) {
  const from = new Date(fromStr);
  const to = new Date(toStr);
  if (from > to) {
    throw new AppError('from date must not be after to date', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const diffDays = (to.getTime() - from.getTime()) / (24 * 60 * 60 * 1000);
  if (diffDays > 62) {
    throw new AppError('Calendar range cannot exceed 62 days', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const user = await User.findOne({ _id: engineerId, role: ROLES.ENGINEER });
  if (!user) {
    throw new AppError('Engineer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const docs = await Complaint.find({
    'assignment.engineers.engineerId': user._id,
    status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS, COMPLAINT_STATUS.COMPLETED] },
    'assignment.scheduledStart': { $gte: from, $lte: to },
  })
    .select('complaintNo status priority assignment.scheduledStart assignment.durationMinutes')
    .sort({ 'assignment.scheduledStart': 1 })
    .lean();

  const grouped = {};
  for (const doc of docs) {
    const key = toIstDateString(new Date(doc.assignment.scheduledStart));
    if (!grouped[key]) grouped[key] = [];
    grouped[key].push({
      id: doc._id.toString(),
      complaintNo: doc.complaintNo,
      status: doc.status,
      priority: doc.priority,
      scheduledStart: doc.assignment.scheduledStart,
      durationMinutes: doc.assignment.durationMinutes,
    });
  }

  return grouped;
}

module.exports = {
  getWorkloadMap,
  listEngineers,
  upsertEngineerProfile,
  getEngineerWorkload,
  getEngineerCalendar,
};
