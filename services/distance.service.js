const { env } = require('../config/env');
const { haversineMeters } = require('../utils/geo');
const { DutySession } = require('../models/DutySession');
const { EmployeeLastLocation } = require('../models/EmployeeLastLocation');

let Complaint = null;
try {
  ({ Complaint } = require('../models/Complaint'));
} catch {
  Complaint = null;
}

function round1(n) {
  return Math.round(n * 10) / 10;
}

async function computeDistanceForEngineer(engineerId, siteLocation, now = new Date()) {
  const duty = await DutySession.findOne({ userId: engineerId, endedAt: null }).lean();
  if (!duty) {
    return { distanceKm: null, approximate: true, reason: 'OFF_DUTY' };
  }

  const last = await EmployeeLastLocation.findOne({ userId: engineerId }).lean();
  if (!last?.capturedAt || !Array.isArray(last?.geo?.coordinates)) {
    return { distanceKm: null, approximate: true, reason: 'STALE' };
  }

  const staleMs = env.LOCATION_STALE_MINUTES * 60 * 1000;
  if (now.getTime() - new Date(last.capturedAt).getTime() > staleMs) {
    return { distanceKm: null, approximate: true, reason: 'STALE' };
  }

  if (last.isMocked || (typeof last.accuracy === 'number' && last.accuracy > 500)) {
    return { distanceKm: null, approximate: true, reason: 'LOW_ACCURACY' };
  }

  const sLat = siteLocation?.latitude ?? siteLocation?.lat;
  const sLng = siteLocation?.longitude ?? siteLocation?.lng;
  if (sLat == null || sLng == null) {
    return { distanceKm: null, approximate: true, reason: 'NO_SITE_COORDINATES' };
  }

  const [eLng, eLat] = last.geo.coordinates;
  const meters = haversineMeters(eLat, eLng, sLat, sLng);
  return {
    distanceKm: round1(meters / 1000),
    approximate: true,
    reason: null,
  };
}

async function getJobDistanceForEngineer(complaintId, engineerId) {
  if (!Complaint) return { distanceKm: null, approximate: true, reason: 'NO_SITE_COORDINATES' };
  const c = await Complaint.findById(complaintId).select('complaintNo title location').lean();
  if (!c) return null;
  const dist = await computeDistanceForEngineer(engineerId, c.location);
  return { complaintId: String(c._id), complaintNo: c.complaintNo, title: c.title, ...dist };
}

async function getNearbyJobsForEngineer(engineerId) {
  if (!Complaint) return [];
  const jobs = await Complaint.find({
    status: { $in: ['ASSIGNED', 'IN_PROGRESS'] },
    'assignment.engineers.engineerId': engineerId,
  })
    .select('complaintNo title status location assignment.scheduledStart')
    .lean();

  const out = [];
  for (const job of jobs) {
    const dist = await computeDistanceForEngineer(engineerId, job.location);
    out.push({
      complaintId: String(job._id),
      complaintNo: job.complaintNo,
      title: job.title,
      status: job.status,
      scheduledStart: job.assignment?.scheduledStart || null,
      ...dist,
    });
  }
  return out.sort((a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity));
}

async function getEngineerDistancesForComplaint(complaintId) {
  if (!Complaint) return null;
  const c = await Complaint.findById(complaintId)
    .select('complaintNo location assignment.engineers.engineerId')
    .populate('assignment.engineers.engineerId', 'name mobile')
    .lean();
  if (!c) return null;

  const list = [];
  for (const e of c.assignment?.engineers || []) {
    const eng = e.engineerId;
    if (!eng) continue;
    const dist = await computeDistanceForEngineer(eng._id, c.location);
    list.push({ engineerId: String(eng._id), name: eng.name, mobile: eng.mobile, ...dist });
  }
  return { complaintId: String(c._id), complaintNo: c.complaintNo, engineers: list };
}

module.exports = {
  computeDistanceForEngineer,
  getJobDistanceForEngineer,
  getNearbyJobsForEngineer,
  getEngineerDistancesForComplaint,
};
