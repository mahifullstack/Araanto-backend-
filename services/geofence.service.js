const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds } = require('../utils/dates');
const { Geofence } = require('../models/Geofence');
const { GeofenceState } = require('../models/GeofenceState');
const { GeofenceEvent } = require('../models/GeofenceEvent');

async function listGeofences(query = {}) {
  const filter = {};
  if (query.type) filter.type = query.type;
  if (query.userId) filter.userId = query.userId;
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;
  return Geofence.find(filter)
    .populate('userId', 'name mobile role')
    .sort({ createdAt: -1 })
    .lean();
}

async function createGeofence({ body, actorId }) {
  try {
    return await Geofence.create({
      name: body.name,
      type: body.type,
      geo: { type: 'Point', coordinates: [body.longitude, body.latitude] },
      radiusMeters: body.radiusMeters,
      userId: body.userId || null,
      customerId: body.customerId || null,
      savedLocationId: body.savedLocationId || null,
      areaCode: body.areaCode || '',
      alertOnEnter: Boolean(body.alertOnEnter),
      alertRecipientIds: body.alertRecipientIds || [],
      isActive: body.isActive ?? true,
      version: 1,
      createdBy: actorId,
      auditLog: [{ action: 'CREATED', by: actorId, at: new Date(), note: `Created ${body.type}` }],
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'An active HOME_BASE geofence already exists for this user',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function updateGeofence({ id, body, actorId }) {
  const fence = await Geofence.findById(id);
  if (!fence) throw new AppError('Geofence not found', 404, ERROR_CODES.NOT_FOUND);

  let resetState = false;
  if (body.latitude !== undefined && body.longitude !== undefined) {
    fence.geo = { type: 'Point', coordinates: [body.longitude, body.latitude] };
    fence.version += 1;
    // Changing home/base requires fresh employee acknowledgement
    if (fence.type === 'HOME_BASE') {
      fence.acknowledgedAt = null;
      fence.acknowledgedVersion = 0;
    }
    resetState = true;
  }
  if (body.radiusMeters !== undefined && body.radiusMeters !== fence.radiusMeters) {
    fence.radiusMeters = body.radiusMeters;
    resetState = true;
  }
  if (body.name !== undefined) fence.name = body.name;
  if (body.areaCode !== undefined) fence.areaCode = body.areaCode;
  if (body.alertOnEnter !== undefined) fence.alertOnEnter = body.alertOnEnter;
  if (body.alertRecipientIds !== undefined) fence.alertRecipientIds = body.alertRecipientIds;
  if (body.isActive !== undefined) {
    if (fence.isActive && !body.isActive) resetState = true;
    fence.isActive = body.isActive;
  }

  fence.auditLog.push({ action: 'UPDATED', by: actorId, at: new Date(), note: 'Geofence updated' });
  await fence.save();

  if (resetState) {
    await GeofenceState.deleteMany({ geofenceId: fence._id });
  }
  return fence;
}

async function listMyGeofences(userId) {
  return Geofence.find({
    isActive: true,
    $or: [{ type: 'HOME_BASE', userId }, { type: 'AREA' }],
  })
    .select('name type radiusMeters areaCode alertOnEnter acknowledgedAt acknowledgedVersion version geo')
    .lean();
}

async function acknowledgeGeofence({ geofenceId, userId }) {
  const fence = await Geofence.findOne({ _id: geofenceId, userId, type: 'HOME_BASE', isActive: true });
  if (!fence) throw new AppError('HOME_BASE geofence not found', 404, ERROR_CODES.NOT_FOUND);
  fence.acknowledgedAt = new Date();
  fence.acknowledgedVersion = fence.version;
  fence.auditLog.push({ action: 'ACKNOWLEDGED', by: userId, at: new Date(), note: `v${fence.version}` });
  await fence.save();
  return fence;
}

async function listEvents(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.userId) filter.userId = query.userId;
  if (query.geofenceId) filter.geofenceId = query.geofenceId;
  if (query.date) {
    const { startOfDay, endOfDay } = getIstDayBounds(new Date(`${query.date}T12:00:00+05:30`));
    filter.capturedAt = { $gte: startOfDay, $lte: endOfDay };
  }

  const [items, total] = await Promise.all([
    GeofenceEvent.find(filter)
      .populate('userId', 'name mobile role')
      .populate('geofenceId', 'name type radiusMeters areaCode')
      .sort({ capturedAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    GeofenceEvent.countDocuments(filter),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
}

module.exports = {
  listGeofences,
  createGeofence,
  updateGeofence,
  listMyGeofences,
  acknowledgeGeofence,
  listEvents,
};
