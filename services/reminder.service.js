const { env } = require('../config/env');
const { USER_STATUS, ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const {
  getIstDayBounds,
  getIstDateKey,
  isInQuietHours,
  isInWorkHours,
  nextTimeAtIst,
  DAY_MS,
} = require('../utils/dates');
const User = require('../models/User');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const {
  Reminder,
  REMINDER_KINDS,
  REMINDER_RULES,
  REMINDER_REPEATS,
  REMINDER_STATUSES,
} = require('../models/Reminder');
const { createNotificationSafe } = require('./notification.service');
const { escapeRegex } = require('../utils/text');

function computeNextRunAt(reminder, now = new Date()) {
  if (reminder.repeat === REMINDER_REPEATS.ONCE) {
    return null;
  }

  let candidate = null;
  if (reminder.repeat === REMINDER_REPEATS.INTERVAL) {
    const stepMs = (reminder.intervalMinutes || env.REMINDER_MIN_INTERVAL_MINUTES) * 60 * 1000;
    candidate = new Date(now.getTime() + stepMs);
  } else if (reminder.repeat === REMINDER_REPEATS.DAILY) {
    candidate = reminder.timeOfDay
      ? nextTimeAtIst(now, reminder.timeOfDay)
      : new Date(now.getTime() + DAY_MS);
  } else if (reminder.repeat === REMINDER_REPEATS.WEEKLY) {
    candidate = new Date(now.getTime() + DAY_MS);
  }

  if (reminder.endAt && candidate && candidate > reminder.endAt) {
    return null;
  }
  return candidate;
}

async function listReminders() {
  return Reminder.find({}).sort({ createdAt: -1 });
}

async function createReminder({ actor, payload }) {
  const startAt = payload.startAt ? new Date(payload.startAt) : new Date();
  return Reminder.create({
    kind: payload.kind,
    ruleType: payload.ruleType || null,
    title: payload.title,
    message: payload.message,
    filters: payload.filters || {},
    recipientIds: payload.recipientIds || [],
    repeat: payload.repeat || REMINDER_REPEATS.ONCE,
    intervalMinutes: payload.intervalMinutes ?? null,
    timeOfDay: payload.timeOfDay || null,
    daysOfWeek: payload.daysOfWeek || [],
    startAt,
    endAt: payload.endAt || null,
    nextRunAt: startAt,
    sound: Boolean(payload.sound),
    status: REMINDER_STATUSES.ACTIVE,
    createdBy: actor.id,
  });
}

async function updateReminder(id, payload) {
  const rem = await Reminder.findById(id);
  if (!rem) {
    throw new AppError('Reminder not found', 404, ERROR_CODES.NOT_FOUND);
  }
  for (const field of ['title', 'message', 'status', 'sound', 'endAt', 'intervalMinutes']) {
    if (payload[field] !== undefined) rem[field] = payload[field];
  }
  await rem.save();
  return rem;
}

async function executeRuleReminder(rem, now) {
  const { startOfDay } = getIstDayBounds(now);
  const dateKey = getIstDateKey(now);
  let sentCount = 0;

  if (rem.ruleType === REMINDER_RULES.OVERDUE || rem.ruleType === REMINDER_RULES.PENDING) {
    const filter = {
      status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS] },
      'assignment.engineers.0': { $exists: true },
    };
    if (rem.ruleType === REMINDER_RULES.OVERDUE) {
      filter['assignment.scheduledStart'] = { $ne: null, $lt: startOfDay };
    }

    const tasks = await Complaint.find(filter).select('complaintNo assignment.engineers').lean();
    for (const task of tasks) {
      const engIds = (task.assignment?.engineers || []).map((e) => e.engineerId);
      // eslint-disable-next-line no-await-in-loop
      const activeEngs = await User.find({ _id: { $in: engIds }, status: USER_STATUS.ACTIVE })
        .select('_id')
        .lean();
      for (const eng of activeEngs) {
        // eslint-disable-next-line no-await-in-loop
        const created = await createNotificationSafe({
          userId: eng._id,
          type: `REMINDER_${rem.ruleType}`,
          title: rem.title,
          message: `${rem.message} (${task.complaintNo})`,
          taskId: task._id,
          reminderId: rem._id,
          sound: rem.sound,
          dedupeKey: `${rem._id}:${eng._id}:${task._id}:${dateKey}`,
        });
        if (created) sentCount += 1;
      }
    }
    return sentCount;
  }

  if (rem.ruleType === REMINDER_RULES.AREA || rem.ruleType === REMINDER_RULES.CATEGORY) {
    const filter = {
      status: { $nin: [COMPLAINT_STATUS.COMPLETED, COMPLAINT_STATUS.CLOSED, COMPLAINT_STATUS.CANCELLED] },
    };
    if (rem.ruleType === REMINDER_RULES.AREA && rem.filters?.area) {
      const re = new RegExp(escapeRegex(rem.filters.area), 'i');
      filter.$or = [{ 'location.addressText': re }, { 'location.landmark': re }, { 'location.city': re }];
    }
    if (rem.ruleType === REMINDER_RULES.CATEGORY && rem.filters?.serviceCategoryId) {
      filter.serviceCategoryId = rem.filters.serviceCategoryId;
    }

    const count = await Complaint.countDocuments(filter);
    if (count === 0) return 0;

    const recipients = await User.find({ _id: { $in: rem.recipientIds }, status: USER_STATUS.ACTIVE })
      .select('_id')
      .lean();
    for (const r of recipients) {
      // eslint-disable-next-line no-await-in-loop
      const created = await createNotificationSafe({
        userId: r._id,
        type: `REMINDER_${rem.ruleType}`,
        title: rem.title,
        message: `${rem.message} (${count} open task(s))`,
        reminderId: rem._id,
        sound: rem.sound,
        dedupeKey: `${rem._id}:${r._id}:${dateKey}`,
      });
      if (created) sentCount += 1;
    }
    return sentCount;
  }

  if (rem.ruleType === REMINDER_RULES.IDLE_ENGINEER) {
    if (!isInWorkHours(now, env.WORK_HOURS_START, env.WORK_HOURS_END)) return 0;
    const recipients = await User.find({ _id: { $in: rem.recipientIds }, status: USER_STATUS.ACTIVE })
      .select('_id')
      .lean();
    for (const r of recipients) {
      // eslint-disable-next-line no-await-in-loop
      const created = await createNotificationSafe({
        userId: r._id,
        type: 'REMINDER_IDLE_ENGINEER',
        title: rem.title,
        message: rem.message,
        reminderId: rem._id,
        sound: rem.sound,
        dedupeKey: `${rem._id}:${r._id}:${dateKey}`,
      });
      if (created) sentCount += 1;
    }
    return sentCount;
  }

  return 0;
}

/**
 * Processes all due reminders atomically (safe across multiple instances and restarts).
 */
async function processDueReminders(now = new Date()) {
  const lockUntil = new Date(now.getTime() + 60 * 1000);
  let processed = 0;
  let sent = 0;

  // Delay sending during quiet hours
  if (isInQuietHours(now, env.QUIET_HOURS_START, env.QUIET_HOURS_END)) {
    const delayedTo = nextTimeAtIst(now, env.QUIET_HOURS_END);
    await Reminder.updateMany(
      {
        status: REMINDER_STATUSES.ACTIVE,
        nextRunAt: { $lte: now },
      },
      { $set: { nextRunAt: delayedTo } }
    );
    return { processed: 0, sent: 0, delayed: true };
  }

  while (true) {
    // eslint-disable-next-line no-await-in-loop
    const rem = await Reminder.findOneAndUpdate(
      {
        status: REMINDER_STATUSES.ACTIVE,
        nextRunAt: { $lte: now },
        $or: [{ lockedUntil: null }, { lockedUntil: { $lt: now } }],
      },
      { $set: { lockedUntil: lockUntil } },
      { new: true }
    );

    if (!rem) break;

    processed += 1;
    if (rem.kind === REMINDER_KINDS.CUSTOM) {
      // eslint-disable-next-line no-await-in-loop
      const recipients = await User.find({ _id: { $in: rem.recipientIds }, status: USER_STATUS.ACTIVE })
        .select('_id')
        .lean();
      const slotKey = Math.floor(rem.nextRunAt.getTime() / 60000);
      for (const r of recipients) {
        // eslint-disable-next-line no-await-in-loop
        const created = await createNotificationSafe({
          userId: r._id,
          type: 'REMINDER_CUSTOM',
          title: rem.title,
          message: rem.message,
          reminderId: rem._id,
          sound: rem.sound,
          dedupeKey: `${rem._id}:${r._id}:${slotKey}`,
        });
        if (created) sent += 1;
      }
    } else {
      // eslint-disable-next-line no-await-in-loop
      sent += await executeRuleReminder(rem, now);
    }

    const nextRun = computeNextRunAt(rem, now);
    // eslint-disable-next-line no-await-in-loop
    await Reminder.updateOne(
      { _id: rem._id },
      {
        $set: {
          lockedUntil: null,
          nextRunAt: nextRun,
          status: nextRun ? REMINDER_STATUSES.ACTIVE : REMINDER_STATUSES.DONE,
        },
      }
    );
  }

  return { processed, sent, delayed: false };
}

module.exports = {
  listReminders,
  createReminder,
  updateReminder,
  processDueReminders,
};
