const { env } = require('../config/env');
const { haversineMeters } = require('../utils/geo');
const { Geofence } = require('../models/Geofence');
const { DutySession } = require('../models/DutySession');
const { EmployeeLastLocation } = require('../models/EmployeeLastLocation');

let Complaint = null;
try {
  ({ Complaint } = require('../models/Complaint'));
} catch {
  Complaint = null;
}

function pointInFence(lat, lng, fence) {
  const [fLng, fLat] = fence.geo.coordinates;
  return haversineMeters(lat, lng, fLat, fLng) <= fence.radiusMeters;
}

async function getAreaMonitor() {
  const areas = await Geofence.find({ type: 'AREA', isActive: true }).lean();
  const now = new Date();
  const staleMs = env.LOCATION_STALE_MINUTES * 60 * 1000;

  const [activeDuties, lastLocations, openTasks] = await Promise.all([
    DutySession.find({ endedAt: null }).select('userId').lean(),
    EmployeeLastLocation.find({ capturedAt: { $gte: new Date(now.getTime() - staleMs) } }).lean(),
    Complaint
      ? Complaint.find({ status: { $in: ['NEW', 'UNDER_REVIEW', 'ASSIGNED', 'IN_PROGRESS'] } })
          .select('status location assignment.scheduledStart assignment.engineers')
          .lean()
      : Promise.resolve([]),
  ]);

  const dutySet = new Set(activeDuties.map((d) => String(d.userId)));
  const liveLocs = lastLocations.filter(
    (l) => dutySet.has(String(l.userId)) && Array.isArray(l?.geo?.coordinates)
  );

  return areas.map((fence) => {
    const staffCount = liveLocs.filter((l) =>
      pointInFence(l.geo.coordinates[1], l.geo.coordinates[0], fence)
    ).length;

    let openCount = 0;
    let unassignedCount = 0;
    let overdueCount = 0;

    for (const t of openTasks) {
      const lat = t.location?.latitude;
      const lng = t.location?.longitude;
      const match =
        lat != null && lng != null
          ? pointInFence(lat, lng, fence)
          : fence.areaCode &&
            String(t.location?.addressText || '')
              .toLowerCase()
              .includes(fence.areaCode.toLowerCase());
      if (!match) continue;
      openCount += 1;
      if (!t.assignment?.engineers?.length) unassignedCount += 1;
      if (t.assignment?.scheduledStart && new Date(t.assignment.scheduledStart) < now) {
        overdueCount += 1;
      }
    }

    return {
      geofenceId: String(fence._id),
      name: fence.name,
      areaCode: fence.areaCode,
      radiusMeters: fence.radiusMeters,
      liveOnDutyStaff: staffCount,
      openTasks: openCount,
      unassignedTasks: unassignedCount,
      overdueTasks: overdueCount,
    };
  });
}

async function getAreaDetail(geofenceId) {
  const board = await getAreaMonitor();
  return board.find((b) => b.geofenceId === String(geofenceId)) || null;
}

async function getSuggestions() {
  if (!Complaint) return [];
  const now = new Date();
  const staleMs = env.LOCATION_STALE_MINUTES * 60 * 1000;
  const [unassigned, activeDuties, liveLocs] = await Promise.all([
    Complaint.find({
      status: { $in: ['NEW', 'UNDER_REVIEW'] },
      'location.latitude': { $ne: null },
      'location.longitude': { $ne: null },
    })
      .select('complaintNo title location priority')
      .limit(50)
      .lean(),
    DutySession.find({ endedAt: null }).select('userId').lean(),
    EmployeeLastLocation.find({ capturedAt: { $gte: new Date(now.getTime() - staleMs) } })
      .populate('userId', 'name role')
      .lean(),
  ]);

  const dutySet = new Set(activeDuties.map((d) => String(d.userId)));
  const engineers = liveLocs.filter(
    (l) =>
      l.userId &&
      l.userId.role === 'ENGINEER' &&
      dutySet.has(String(l.userId._id)) &&
      Array.isArray(l?.geo?.coordinates)
  );

  return unassigned.map((task) => {
    const candidates = engineers
      .map((eng) => {
        const km = haversineMeters(
          eng.geo.coordinates[1],
          eng.geo.coordinates[0],
          task.location.latitude,
          task.location.longitude
        ) / 1000;
        return {
          engineerId: String(eng.userId._id),
          name: eng.userId.name,
          distanceKm: Math.round(km * 10) / 10,
          approximate: true,
        };
      })
      .sort((a, b) => a.distanceKm - b.distanceKm)
      .slice(0, 5);
    return {
      complaintId: String(task._id),
      complaintNo: task.complaintNo,
      title: task.title,
      priority: task.priority,
      suggestedEngineers: candidates,
    };
  });
}

async function getPermissionOverview() {
  const rows = await EmployeeLastLocation.find({})
    .populate('userId', 'name mobile role')
    .select('userId permissionStatus permissionReportedAt')
    .lean();
  return rows.map((r) => ({
    userId: r.userId?._id ? String(r.userId._id) : null,
    name: r.userId?.name || '',
    role: r.userId?.role || '',
    permissionStatus: r.permissionStatus,
    permissionReportedAt: r.permissionReportedAt,
  }));
}

module.exports = {
  getAreaMonitor,
  getAreaDetail,
  getSuggestions,
  getPermissionOverview,
};
