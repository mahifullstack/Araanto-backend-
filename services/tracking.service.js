const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDayBounds, getIstDateKey } = require('../utils/dates');
const { TrackingConsent } = require('../models/TrackingConsent');
const { DutySession } = require('../models/DutySession');
const { LocationPoint } = require('../models/LocationPoint');
const { EmployeeLastLocation } = require('../models/EmployeeLastLocation');

const MAX_FUTURE_MS = 2 * 60 * 1000;
const MAX_AGE_MS = 24 * 60 * 60 * 1000;

function assertTrackingEnabled() {
  if (!env.LOCATION_TRACKING_ENABLED) {
    throw new AppError('Location tracking is disabled', 403, ERROR_CODES.TRACKING_DISABLED);
  }
}

async function expireStaleSessionIfNeeded(userId, now = new Date()) {
  const maxMs = env.DUTY_MAX_HOURS * 60 * 60 * 1000;
  const active = await DutySession.findOne({ userId, endedAt: null });
  if (!active) return null;
  if (now.getTime() - active.startedAt.getTime() >= maxMs) {
    active.endedAt = new Date(active.startedAt.getTime() + maxMs);
    active.endReason = 'AUTO';
    await active.save();
    return null;
  }
  return active;
}

async function hasCurrentConsent(userId) {
  const consent = await TrackingConsent.findOne({
    userId,
    version: env.CONSENT_VERSION,
  }).lean();
  return Boolean(consent && consent.accepted && !consent.withdrawnAt);
}

async function getMyStatus(userId) {
  const consent = await TrackingConsent.findOne({
    userId,
    version: env.CONSENT_VERSION,
  }).lean();
  const consented = Boolean(consent && consent.accepted && !consent.withdrawnAt);
  const activeSession = consented ? await expireStaleSessionIfNeeded(userId) : null;
  const last = await EmployeeLastLocation.findOne({ userId }).lean();

  let status = 'NO_CONSENT';
  if (consented) {
    if (!activeSession) {
      status = 'OFF_DUTY';
    } else if (
      last?.capturedAt &&
      Date.now() - new Date(last.capturedAt).getTime() <= env.LOCATION_STALE_MINUTES * 60 * 1000
    ) {
      status = 'ON_DUTY_LIVE';
    } else {
      status = 'ON_DUTY_STALE';
    }
  }

  return {
    trackingEnabled: env.LOCATION_TRACKING_ENABLED,
    consentVersion: env.CONSENT_VERSION,
    consented,
    status,
    intervalSeconds: env.LOCATION_INTERVAL_SECONDS,
    activeSession: activeSession
      ? { id: activeSession._id.toString(), startedAt: activeSession.startedAt }
      : null,
    permissionStatus: last?.permissionStatus || 'UNKNOWN',
  };
}

async function recordConsent({ userId, version, accepted, deviceInfo = '' }) {
  assertTrackingEnabled();
  const now = new Date();

  const doc = await TrackingConsent.findOneAndUpdate(
    { userId, version },
    {
      $set: {
        accepted,
        acceptedAt: accepted ? now : null,
        withdrawnAt: accepted ? null : now,
        deviceInfo,
      },
    },
    { upsert: true, new: true }
  );

  // Withdrawing consent ends duty immediately
  if (!accepted) {
    await DutySession.updateMany(
      { userId, endedAt: null },
      { $set: { endedAt: now, endReason: 'CONSENT_WITHDRAWN' } }
    );
  }

  return {
    version: doc.version,
    accepted: doc.accepted,
    acceptedAt: doc.acceptedAt,
    withdrawnAt: doc.withdrawnAt,
  };
}

async function startDuty(userId) {
  assertTrackingEnabled();
  const ok = await hasCurrentConsent(userId);
  if (!ok) {
    throw new AppError(
      `Consent for version ${env.CONSENT_VERSION} is required before starting duty`,
      403,
      ERROR_CODES.CONSENT_REQUIRED
    );
  }

  const existing = await expireStaleSessionIfNeeded(userId);
  if (existing) {
    return { id: existing._id.toString(), startedAt: existing.startedAt, alreadyActive: true };
  }

  try {
    const session = await DutySession.create({ userId, startedAt: new Date(), source: 'MANUAL' });
    return { id: session._id.toString(), startedAt: session.startedAt, alreadyActive: false };
  } catch (err) {
    if (err.code === 11000) {
      const active = await DutySession.findOne({ userId, endedAt: null });
      return { id: active._id.toString(), startedAt: active.startedAt, alreadyActive: true };
    }
    throw err;
  }
}

async function stopDuty(userId) {
  const now = new Date();
  const active = await DutySession.findOneAndUpdate(
    { userId, endedAt: null },
    { $set: { endedAt: now, endReason: 'USER' } },
    { new: true }
  );
  if (!active) {
    return { stopped: false, message: 'No active duty session' };
  }
  return {
    stopped: true,
    sessionId: active._id.toString(),
    startedAt: active.startedAt,
    endedAt: active.endedAt,
  };
}

async function ingestPoints({ userId, points }) {
  assertTrackingEnabled();
  const consented = await hasCurrentConsent(userId);
  if (!consented) {
    throw new AppError('Tracking consent is required', 403, ERROR_CODES.CONSENT_REQUIRED);
  }

  const now = new Date();
  await expireStaleSessionIfNeeded(userId, now);

  const sessions = await DutySession.find({
    userId,
    $or: [{ endedAt: null }, { endedAt: { $gte: new Date(now.getTime() - MAX_AGE_MS) } }],
  })
    .sort({ startedAt: -1 })
    .lean();

  if (sessions.length === 0) {
    throw new AppError('No active duty session', 409, ERROR_CODES.DUTY_NOT_ACTIVE);
  }

  let accepted = 0;
  let duplicates = 0;
  const rejected = [];
  const acceptedPoints = [];
  let newestPoint = null;

  for (const pt of points) {
    const capturedAt = new Date(pt.capturedAt);
    const diff = capturedAt.getTime() - now.getTime();
    if (diff > MAX_FUTURE_MS) {
      rejected.push({ clientPointId: pt.clientPointId, reason: 'FUTURE_TIMESTAMP' });
      continue;
    }
    if (now.getTime() - capturedAt.getTime() > MAX_AGE_MS) {
      rejected.push({ clientPointId: pt.clientPointId, reason: 'TOO_OLD' });
      continue;
    }

    const matchingSession = sessions.find(
      (s) =>
        capturedAt.getTime() >= new Date(s.startedAt).getTime() &&
        (!s.endedAt || capturedAt.getTime() <= new Date(s.endedAt).getTime())
    );
    if (!matchingSession) {
      rejected.push({ clientPointId: pt.clientPointId, reason: 'OUTSIDE_DUTY_SESSION' });
      continue;
    }

    try {
      await LocationPoint.create({
        userId,
        sessionId: matchingSession._id,
        geo: { type: 'Point', coordinates: [pt.longitude, pt.latitude] },
        accuracy: pt.accuracy ?? null,
        speed: pt.speed ?? null,
        batteryLevel: pt.batteryLevel ?? null,
        isMocked: Boolean(pt.isMocked),
        capturedAt,
        receivedAt: now,
        clientPointId: pt.clientPointId,
      });
      accepted += 1;
      acceptedPoints.push({
        latitude: pt.latitude,
        longitude: pt.longitude,
        accuracy: pt.accuracy ?? null,
        isMocked: Boolean(pt.isMocked),
        capturedAt,
      });
      if (!newestPoint || capturedAt > newestPoint.capturedAt) {
        newestPoint = {
          latitude: pt.latitude,
          longitude: pt.longitude,
          accuracy: pt.accuracy ?? null,
          isMocked: Boolean(pt.isMocked),
          capturedAt,
        };
      }
    } catch (err) {
      if (err.code === 11000) {
        duplicates += 1;
      } else {
        rejected.push({ clientPointId: pt.clientPointId, reason: 'SAVE_ERROR' });
      }
    }
  }

  // Update EmployeeLastLocation only when newer than currently stored point
  if (newestPoint) {
    const existingLast = await EmployeeLastLocation.findOne({ userId }).lean();
    if (!existingLast?.capturedAt || newestPoint.capturedAt > new Date(existingLast.capturedAt)) {
      await EmployeeLastLocation.findOneAndUpdate(
        { userId },
        {
          $set: {
            geo: { type: 'Point', coordinates: [newestPoint.longitude, newestPoint.latitude] },
            accuracy: newestPoint.accuracy,
            capturedAt: newestPoint.capturedAt,
            isMocked: newestPoint.isMocked,
          },
        },
        { upsert: true }
      );
    }
  }

  // Non-blocking geofence evaluation hook (Module 4.26)
  if (acceptedPoints.length > 0) {
    try {
      const geofenceEvaluator = require('./geofenceEvaluator.service');
      await geofenceEvaluator.evaluatePoints(userId, acceptedPoints, now);
    } catch {
      // Geofence evaluation failures must never fail point ingestion
    }
  }

  return {
    accepted,
    duplicates,
    rejectedCount: rejected.length,
    rejected,
    intervalSeconds: env.LOCATION_INTERVAL_SECONDS,
  };
}

async function reportPermissionStatus({ userId, permissionStatus }) {
  const doc = await EmployeeLastLocation.findOneAndUpdate(
    { userId },
    { $set: { permissionStatus, permissionReportedAt: new Date() } },
    { upsert: true, new: true }
  );
  return { permissionStatus: doc.permissionStatus, permissionReportedAt: doc.permissionReportedAt };
}

async function getEmployeeHistoryPoints({ userId, dateStr }) {
  const targetDate = dateStr || getIstDateKey(new Date());
  const { startOfDay, endOfDay } = getIstDayBounds(new Date(`${targetDate}T12:00:00+05:30`));

  const pts = await LocationPoint.find({
    userId,
    capturedAt: { $gte: startOfDay, $lte: endOfDay },
  })
    .sort({ capturedAt: 1 })
    .lean();

  const gapThresholdMs = env.LOCATION_INTERVAL_SECONDS * 2 * 1000;
  let prevTime = null;
  const points = pts.map((p) => {
    const t = new Date(p.capturedAt).getTime();
    const gapAfterPrevious = prevTime !== null && t - prevTime > gapThresholdMs;
    prevTime = t;
    return {
      latitude: p.geo.coordinates[1],
      longitude: p.geo.coordinates[0],
      accuracy: p.accuracy,
      speed: p.speed,
      batteryLevel: p.batteryLevel,
      isMocked: Boolean(p.isMocked),
      capturedAt: p.capturedAt,
      gapBefore: gapAfterPrevious,
    };
  });

  return { date: targetDate, count: points.length, points };
}

module.exports = {
  hasCurrentConsent,
  getMyStatus,
  recordConsent,
  startDuty,
  stopDuty,
  ingestPoints,
  reportPermissionStatus,
  getEmployeeHistoryPoints,
};
