const { ERROR_CODES, ROLES, PERMISSIONS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/money');
const { SalesActivity } = require('../models/SalesActivity');

const TWENTY_FOUR_HOURS_MS = 24 * 60 * 60 * 1000;

function canViewAllActivities(actor) {
  if (!actor) return false;
  if (actor.role === ROLES.SUPER_ADMIN) return true;
  return (
    Array.isArray(actor.permissions) &&
    (actor.permissions.includes(PERMISSIONS.SALES_VIEW) ||
      actor.permissions.includes(PERMISSIONS.SALES_MANAGE))
  );
}

function assertActivityAccess(actor) {
  if (canViewAllActivities(actor) || actor.role === ROLES.SALES) {
    return;
  }
  throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
}

async function createActivity({ actor, payload }) {
  if (actor.role !== ROLES.SALES && !canViewAllActivities(actor)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const activityAt = payload.activityAt ? new Date(payload.activityAt) : new Date();
  if (activityAt.getTime() > Date.now() + 60 * 1000) {
    throw new AppError('activityAt cannot be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (payload.nextFollowUpAt && new Date(payload.nextFollowUpAt) <= activityAt) {
    throw new AppError('nextFollowUpAt must be after activityAt', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  return SalesActivity.create({
    salesPersonId: actor.id,
    customerId: payload.customerId || null,
    enquiryId: payload.enquiryId || null,
    saleId: payload.saleId || null,
    type: payload.type,
    notes: payload.notes,
    activityAt,
    nextFollowUpAt: payload.nextFollowUpAt || null,
  });
}

async function listActivities({ actor, query }) {
  assertActivityAccess(actor);

  const viewAll = canViewAllActivities(actor);
  const { customerId, enquiryId, type, salesPersonId, from, to, page, limit } = query;
  const filter = { isDeleted: false };

  if (!viewAll && actor.role === ROLES.SALES) {
    filter.salesPersonId = actor.id;
  } else if (salesPersonId) {
    filter.salesPersonId = salesPersonId;
  }

  if (customerId) filter.customerId = customerId;
  if (enquiryId) filter.enquiryId = enquiryId;
  if (type) filter.type = type;

  if (from || to) {
    filter.activityAt = {};
    if (from) filter.activityAt.$gte = new Date(from);
    if (to) filter.activityAt.$lte = new Date(to);
  }

  const skip = (page - 1) * limit;
  const [activities, total] = await Promise.all([
    SalesActivity.find(filter).sort({ activityAt: -1 }).skip(skip).limit(limit),
    SalesActivity.countDocuments(filter),
  ]);

  return {
    activities,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function listFollowUps({ actor, query }) {
  assertActivityAccess(actor);

  const viewAll = canViewAllActivities(actor);
  const { due = 'today', page = 1, limit = 20 } = query;
  const { startOfDay, endOfDay } = getIstDayBounds(new Date());

  const filter = {
    isDeleted: false,
    followUpDone: false,
    nextFollowUpAt: { $ne: null },
  };

  if (!viewAll && actor.role === ROLES.SALES) {
    filter.salesPersonId = actor.id;
  }

  if (due === 'today') {
    filter.nextFollowUpAt = { $gte: startOfDay, $lte: endOfDay };
  } else if (due === 'overdue') {
    filter.nextFollowUpAt = { $lt: startOfDay };
  } else if (due === 'upcoming') {
    filter.nextFollowUpAt = { $gt: endOfDay };
  }

  const skip = (page - 1) * limit;
  const [followUps, total] = await Promise.all([
    SalesActivity.find(filter).sort({ nextFollowUpAt: 1 }).skip(skip).limit(limit),
    SalesActivity.countDocuments(filter),
  ]);

  return {
    followUps,
    meta: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    },
  };
}

async function findScopedActivity({ actor, id }) {
  assertActivityAccess(actor);

  const activity = await SalesActivity.findOne({ _id: id, isDeleted: false });
  if (!activity) {
    throw new AppError('Activity not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (!canViewAllActivities(actor) && activity.salesPersonId.toString() !== actor.id) {
    throw new AppError('Activity not found', 404, ERROR_CODES.NOT_FOUND);
  }

  return activity;
}

async function updateActivity({ actor, id, payload }) {
  const activity = await findScopedActivity({ actor, id });

  if (activity.salesPersonId.toString() !== actor.id) {
    throw new AppError('Only the activity owner can edit this activity', 403, ERROR_CODES.FORBIDDEN);
  }

  if (Date.now() - activity.createdAt.getTime() > TWENTY_FOUR_HOURS_MS) {
    throw new AppError(
      'Activities can only be edited within 24 hours of creation',
      409,
      ERROR_CODES.SALE_LOCKED
    );
  }

  const nextActivityAt = payload.activityAt ? new Date(payload.activityAt) : activity.activityAt;
  if (nextActivityAt.getTime() > Date.now() + 60 * 1000) {
    throw new AppError('activityAt cannot be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (
    payload.nextFollowUpAt !== undefined &&
    payload.nextFollowUpAt !== null &&
    new Date(payload.nextFollowUpAt) <= nextActivityAt
  ) {
    throw new AppError('nextFollowUpAt must be after activityAt', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (payload.type !== undefined) activity.type = payload.type;
  if (payload.notes !== undefined) activity.notes = payload.notes;
  if (payload.activityAt !== undefined) activity.activityAt = nextActivityAt;
  if (payload.nextFollowUpAt !== undefined) activity.nextFollowUpAt = payload.nextFollowUpAt;

  await activity.save();
  return activity;
}

async function markFollowUpDone({ actor, id }) {
  const activity = await findScopedActivity({ actor, id });

  if (activity.salesPersonId.toString() !== actor.id && !canViewAllActivities(actor)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  activity.followUpDone = true;
  await activity.save();
  return activity;
}

async function deleteActivity({ actor, id }) {
  const activity = await findScopedActivity({ actor, id });

  if (activity.salesPersonId.toString() !== actor.id) {
    throw new AppError('Only the activity owner can delete this activity', 403, ERROR_CODES.FORBIDDEN);
  }

  if (Date.now() - activity.createdAt.getTime() > TWENTY_FOUR_HOURS_MS) {
    throw new AppError(
      'Activities can only be deleted within 24 hours of creation',
      409,
      ERROR_CODES.SALE_LOCKED
    );
  }

  activity.isDeleted = true;
  await activity.save();
  return activity;
}

module.exports = {
  createActivity,
  listActivities,
  listFollowUps,
  updateActivity,
  markFollowUpDone,
  deleteActivity,
};
