const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { escapeRegex } = require('../utils/text');
const { haversineMeters, buildMapUrl } = require('../utils/geo');
const User = require('../models/User');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const { TrackingConsent } = require('../models/TrackingConsent');
const { DutySession } = require('../models/DutySession');
const { EmployeeLastLocation } = require('../models/EmployeeLastLocation');
const { LocationViewLog } = require('../models/LocationViewLog');
const { getEmployeeHistoryPoints } = require('./tracking.service');

const TRACKED_ROLES = [ROLES.SALES, ROLES.ENGINEER];

function computeTrackingState({ consented, activeSession, last, now = new Date() }) {
  if (!consented) return 'NO_CONSENT';
  if (!activeSession) return 'OFF_DUTY';
  const staleMs = env.LOCATION_STALE_MINUTES * 60 * 1000;
  if (last?.capturedAt && now.getTime() - new Date(last.capturedAt).getTime() <= staleMs) {
    return 'ON_DUTY_LIVE';
  }
  return 'ON_DUTY_STALE';
}

async function listEmployeeLocations({ query = {} }) {
  const now = new Date();
  const userFilter = { role: { $in: TRACKED_ROLES }, status: USER_STATUS.ACTIVE };
  if (query.role) userFilter.role = query.role;
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    userFilter.$or = [{ name: re }, { mobile: re }];
  }

  const users = await User.find(userFilter).select('name mobile role').lean();
  const userIds = users.map((u) => u._id);

  const [consents, activeSessions, lastLocs] = await Promise.all([
    TrackingConsent.find({ userId: { $in: userIds }, version: env.CONSENT_VERSION }).lean(),
    DutySession.find({ userId: { $in: userIds }, endedAt: null }).lean(),
    EmployeeLastLocation.find({ userId: { $in: userIds } }).lean(),
  ]);

  const consentMap = new Map(consents.map((c) => [c.userId.toString(), Boolean(c.accepted && !c.withdrawnAt)]));
  const sessionMap = new Map(activeSessions.map((s) => [s.userId.toString(), s]));
  const lastMap = new Map(lastLocs.map((l) => [l.userId.toString(), l]));

  let rows = users.map((u) => {
    const id = u._id.toString();
    const consented = consentMap.get(id) || false;
    const activeSession = sessionMap.get(id) || null;
    const last = lastMap.get(id) || null;
    const status = computeTrackingState({ consented, activeSession, last, now });

    // Privacy rule: do NOT show current position when OFF_DUTY or NO_CONSENT
    const showPos = Boolean(activeSession && last?.geo?.coordinates?.length === 2);
    const lat = showPos ? last.geo.coordinates[1] : null;
    const lng = showPos ? last.geo.coordinates[0] : null;

    return {
      userId: id,
      name: u.name,
      mobile: u.mobile,
      role: u.role,
      status,
      location: showPos
        ? {
            latitude: lat,
            longitude: lng,
            accuracy: last.accuracy,
            capturedAt: last.capturedAt,
            isMocked: Boolean(last.isMocked),
            mapUrl: buildMapUrl(lat, lng),
          }
        : null,
      permissionStatus: last?.permissionStatus || 'UNKNOWN',
    };
  });

  if (query.status) {
    rows = rows.filter((r) => r.status === query.status);
  }
  return rows;
}

async function getEmployeeLocation({ viewerId, userId }) {
  const user = await User.findOne({ _id: userId, role: { $in: TRACKED_ROLES } })
    .select('name mobile role status')
    .lean();
  if (!user) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);

  await LocationViewLog.create({ viewerId, employeeId: user._id, type: 'LAST', at: new Date() });

  const [consent, activeSession, last] = await Promise.all([
    TrackingConsent.findOne({ userId, version: env.CONSENT_VERSION }).lean(),
    DutySession.findOne({ userId, endedAt: null }).lean(),
    EmployeeLastLocation.findOne({ userId }).lean(),
  ]);

  const consented = Boolean(consent && consent.accepted && !consent.withdrawnAt);
  const status = computeTrackingState({ consented, activeSession, last });
  const showPos = Boolean(activeSession && last?.geo?.coordinates?.length === 2);

  return {
    userId: user._id.toString(),
    name: user.name,
    role: user.role,
    status,
    location: showPos
      ? {
          latitude: last.geo.coordinates[1],
          longitude: last.geo.coordinates[0],
          accuracy: last.accuracy,
          capturedAt: last.capturedAt,
          isMocked: Boolean(last.isMocked),
          mapUrl: buildMapUrl(last.geo.coordinates[1], last.geo.coordinates[0]),
        }
      : null,
  };
}

async function getEmployeeHistoryForAdmin({ viewerId, userId, dateStr }) {
  const user = await User.findOne({ _id: userId, role: { $in: TRACKED_ROLES } })
    .select('name role')
    .lean();
  if (!user) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);

  const history = await getEmployeeHistoryPoints({ userId, dateStr });

  await LocationViewLog.create({
    viewerId,
    employeeId: user._id,
    type: 'HISTORY',
    date: history.date,
    at: new Date(),
  });

  return { employee: { userId: user._id.toString(), name: user.name, role: user.role }, ...history };
}

async function getNearbyEngineersForComplaint(complaintId) {
  const complaint = await Complaint.findById(complaintId).select('location complaintNo').lean();
  if (!complaint) throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);

  const lat = complaint.location?.latitude;
  const lng = complaint.location?.longitude;
  if (typeof lat !== 'number' || typeof lng !== 'number') {
    return { complaintNo: complaint.complaintNo, reason: 'NO_COORDINATES', engineers: [] };
  }

  const live = await listEmployeeLocations({ query: { role: 'ENGINEER', status: 'ON_DUTY_LIVE' } });
  const engIds = live.map((e) => e.userId);

  const pendingCounts = engIds.length
    ? await Complaint.aggregate([
        {
          $match: {
            status: { $in: [COMPLAINT_STATUS.ASSIGNED, COMPLAINT_STATUS.IN_PROGRESS] },
            'assignment.engineers.engineerId': {
              $in: engIds.map((id) => require('mongoose').Types.ObjectId.createFromHexString(id)),
            },
          },
        },
        { $unwind: '$assignment.engineers' },
        { $group: { _id: '$assignment.engineers.engineerId', count: { $sum: 1 } } },
      ])
    : [];
  const countMap = new Map(pendingCounts.map((r) => [r._id.toString(), r.count]));

  const suggestions = live
    .filter((e) => e.location)
    .map((e) => ({
      userId: e.userId,
      name: e.name,
      distanceMeters: Math.round(haversineMeters(lat, lng, e.location.latitude, e.location.longitude)),
      pendingJobs: countMap.get(e.userId) || 0,
      lastCapturedAt: e.location.capturedAt,
    }))
    .sort((a, b) => a.distanceMeters - b.distanceMeters);

  return { complaintNo: complaint.complaintNo, engineers: suggestions };
}

module.exports = {
  listEmployeeLocations,
  getEmployeeLocation,
  getEmployeeHistoryForAdmin,
  getNearbyEngineersForComplaint,
};
