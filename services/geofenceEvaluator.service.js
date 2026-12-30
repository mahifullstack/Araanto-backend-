const { env } = require('../config/env');
const { haversineMeters } = require('../utils/geo');
const { Geofence } = require('../models/Geofence');
const { GeofenceState } = require('../models/GeofenceState');
const { GeofenceEvent } = require('../models/GeofenceEvent');
const User = require('../models/User');

let Notification = null;
try {
  Notification = require('../models/Notification');
} catch {
  Notification = null;
}

const OFFLINE_NO_ALERT_MS = 30 * 60 * 1000;

/**
 * Evaluates accepted location points against applicable active geofences.
 * Never throws to callers during upload.
 */
async function evaluatePoints(userId, points = [], now = new Date()) {
  if (!env.GEOFENCE_ENABLED || !Array.isArray(points) || points.length === 0) {
    return { eventsCreated: 0, alertsSent: 0 };
  }

  const fences = await Geofence.find({
    isActive: true,
    $or: [{ type: 'HOME_BASE', userId }, { type: { $in: ['AREA', 'CUSTOMER_SITE'] } }],
  }).lean();

  if (fences.length === 0) return { eventsCreated: 0, alertsSent: 0 };

  // Sort strictly by capture time
  const sorted = [...points].sort(
    (a, b) => new Date(a.capturedAt).getTime() - new Date(b.capturedAt).getTime()
  );

  const confirmNeeded = env.GEOFENCE_CONFIRM_POINTS;
  const exitBuffer = env.GEOFENCE_EXIT_BUFFER_METERS;
  const cooldownMs = env.GEOFENCE_EVENT_COOLDOWN_MINUTES * 60 * 1000;

  let eventsCreated = 0;
  let alertsSent = 0;
  let userDoc = null;

  for (const fence of fences) {
    const [fLng, fLat] = fence.geo.coordinates;
    let state = await GeofenceState.findOne({ userId, geofenceId: fence._id });
    if (!state) {
      state = new GeofenceState({
        userId,
        geofenceId: fence._id,
        isInside: false,
        insideCount: 0,
        outsideCount: 0,
      });
    }

    for (const pt of sorted) {
      if (pt.isMocked) continue;
      if (typeof pt.accuracy === 'number' && pt.accuracy > fence.radiusMeters) continue;

      const capturedAt = new Date(pt.capturedAt);
      if (state.lastPointAt && capturedAt <= state.lastPointAt) continue;

      const dist = haversineMeters(pt.latitude, pt.longitude, fLat, fLng);
      const inside = dist <= fence.radiusMeters;
      const outside = dist > fence.radiusMeters + exitBuffer;

      state.lastPointAt = capturedAt;

      if (!state.isInside) {
        if (inside) {
          state.insideCount += 1;
          state.outsideCount = 0;
          if (state.insideCount >= confirmNeeded) {
            state.isInside = true;
            state.insideCount = 0;

            const eventKey = `${userId}:${fence._id}:ENTER:${capturedAt.toISOString()}`;
            let shouldAlert = false;
            const isFresh = now.getTime() - capturedAt.getTime() <= OFFLINE_NO_ALERT_MS;
            const cooldownOk =
              !state.lastAlertAt || capturedAt.getTime() - state.lastAlertAt.getTime() >= cooldownMs;

            if (
              fence.alertOnEnter &&
              isFresh &&
              cooldownOk &&
              fence.alertRecipientIds?.length > 0
            ) {
              if (fence.type === 'HOME_BASE') {
                const acked =
                  fence.acknowledgedAt && fence.acknowledgedVersion === fence.version;
                shouldAlert = Boolean(env.HOME_ARRIVAL_ALERT_ENABLED && acked);
              } else {
                shouldAlert = true;
              }
            }

            try {
              await GeofenceEvent.create({
                userId,
                geofenceId: fence._id,
                type: 'ENTER',
                capturedAt,
                accuracy: pt.accuracy ?? null,
                alerted: shouldAlert,
                eventKey,
              });
              eventsCreated += 1;

              if (shouldAlert) {
                state.lastAlertAt = capturedAt;
                if (Notification) {
                  if (!userDoc) userDoc = await User.findById(userId).select('name').lean();
                  for (const recipientId of fence.alertRecipientIds) {
                    await Notification.create({
                      userId: recipientId,
                      type: fence.type === 'HOME_BASE' ? 'HOME_ARRIVAL' : 'GEOFENCE_ENTER',
                      title: fence.type === 'HOME_BASE' ? 'Home/Base Arrival' : 'Geofence Entry',
                      message: `${userDoc?.name || 'Employee'} entered ${fence.name} at ${capturedAt.toISOString()}`,
                      dedupeKey: `gf:${eventKey}:${recipientId}`,
                    }).catch(() => {});
                    alertsSent += 1;
                  }
                }
              }
            } catch (err) {
              if (err && err.code !== 11000) throw err;
            }
          }
        } else {
          state.insideCount = 0;
        }
      } else if (outside) {
        state.outsideCount += 1;
        state.insideCount = 0;
        if (state.outsideCount >= confirmNeeded) {
          state.isInside = false;
          state.outsideCount = 0;
          const eventKey = `${userId}:${fence._id}:EXIT:${capturedAt.toISOString()}`;
          try {
            await GeofenceEvent.create({
              userId,
              geofenceId: fence._id,
              type: 'EXIT',
              capturedAt,
              accuracy: pt.accuracy ?? null,
              alerted: false,
              eventKey,
            });
            eventsCreated += 1;
          } catch (err) {
            if (err && err.code !== 11000) throw err;
          }
        }
      } else {
        state.outsideCount = 0;
      }
    }

    await state.save();
  }

  return { eventsCreated, alertsSent };
}

module.exports = { evaluatePoints };
