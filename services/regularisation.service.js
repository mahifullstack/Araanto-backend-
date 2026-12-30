const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getIstDateKey, DAY_MS } = require('../utils/dates');
const { AttendanceSession } = require('../models/AttendanceSession');
const { RegularisationRequest } = require('../models/RegularisationRequest');
const { computeSessionMinutes } = require('./workingHours.service');

function assertWithinWindow(workDate, now = new Date()) {
  const todayKey = getIstDateKey(now);
  if (workDate > todayKey) {
    throw new AppError('Cannot regularise a future date', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  const todayDate = new Date(`${todayKey}T00:00:00.000Z`);
  const reqDate = new Date(`${workDate}T00:00:00.000Z`);
  const diffDays = Math.floor((todayDate.getTime() - reqDate.getTime()) / DAY_MS);
  if (diffDays > env.REGULARISATION_MAX_DAYS_BACK) {
    throw new AppError(
      `Regularisation allowed only within last ${env.REGULARISATION_MAX_DAYS_BACK} days`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
}

function assertValidTimes(clockInAt, clockOutAt, now = new Date()) {
  if (clockInAt && clockInAt.getTime() > now.getTime()) {
    throw new AppError('Clock-in time cannot be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (clockOutAt && clockOutAt.getTime() > now.getTime()) {
    throw new AppError('Clock-out time cannot be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (clockInAt && clockOutAt) {
    if (clockOutAt <= clockInAt) {
      throw new AppError(
        'Clock-out time must be after clock-in time',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    const maxMs = env.MAX_SESSION_HOURS * 60 * 60 * 1000;
    if (clockOutAt.getTime() - clockInAt.getTime() > maxMs) {
      throw new AppError(
        `Session duration cannot exceed ${env.MAX_SESSION_HOURS} hours`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  }
}

async function assertNoOverlap(userId, start, end, excludeSessionId = null) {
  if (!start || !end) return;
  const filter = {
    userId,
    clockOutAt: { $ne: null },
    clockInAt: { $lt: end },
    clockOutAt: { $gt: start },
  };
  if (excludeSessionId) {
    filter._id = { $ne: excludeSessionId };
  }
  const overlapping = await AttendanceSession.findOne(filter).lean();
  if (overlapping) {
    throw new AppError(
      'Requested times overlap with an existing attendance session',
      409,
      ERROR_CODES.ATTENDANCE_OVERLAP
    );
  }
}

async function createRequest({ userId, body, now = new Date() }) {
  assertWithinWindow(body.workDate, now);

  let session = null;
  if (body.sessionId) {
    session = await AttendanceSession.findOne({ _id: body.sessionId, userId });
    if (!session) {
      throw new AppError('Attendance session not found', 404, ERROR_CODES.NOT_FOUND);
    }
  }

  const reqIn = body.requestedClockInAt
    ? new Date(body.requestedClockInAt)
    : session?.clockInAt || null;
  const reqOut = body.requestedClockOutAt
    ? new Date(body.requestedClockOutAt)
    : session?.clockOutAt || null;

  assertValidTimes(reqIn, reqOut, now);

  try {
    const request = await RegularisationRequest.create({
      userId,
      workDate: body.workDate,
      sessionId: body.sessionId || null,
      type: body.type,
      requestedClockInAt: reqIn,
      requestedClockOutAt: reqOut,
      reason: body.reason,
      status: 'PENDING',
    });
    return request;
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'A pending regularisation request already exists for this date/session',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function listMyRequests(userId, query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = { userId };
  if (query.status) filter.status = query.status;

  const [items, total] = await Promise.all([
    RegularisationRequest.find(filter)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RegularisationRequest.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function cancelMyRequest(userId, requestId) {
  const updated = await RegularisationRequest.findOneAndUpdate(
    { _id: requestId, userId, status: 'PENDING' },
    { $set: { status: 'CANCELLED', decidedAt: new Date() } },
    { new: true }
  );
  if (!updated) {
    const exists = await RegularisationRequest.findOne({ _id: requestId, userId }).lean();
    if (!exists) {
      throw new AppError('Regularisation request not found', 404, ERROR_CODES.NOT_FOUND);
    }
    throw new AppError('Only pending requests can be cancelled', 409, ERROR_CODES.ALREADY_DECIDED);
  }
  return updated;
}

async function listAdminRequests(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.userId) filter.userId = query.userId;
  if (query.workDate) filter.workDate = query.workDate;

  const [items, total] = await Promise.all([
    RegularisationRequest.find(filter)
      .populate('userId', 'name mobile email role')
      .populate('sessionId')
      .populate('decidedBy', 'name role')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    RegularisationRequest.countDocuments(filter),
  ]);

  return {
    items,
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function decideRequest({ requestId, decision, remarks = '', actorId, now = new Date() }) {
  const reqDoc = await RegularisationRequest.findById(requestId).populate('userId', 'role');
  if (!reqDoc) {
    throw new AppError('Regularisation request not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const targetUserId = reqDoc.userId?._id || reqDoc.userId;
  const targetRole = reqDoc.userId?.role || 'ENGINEER';

  if (String(targetUserId) === String(actorId)) {
    throw new AppError(
      'You cannot approve or reject your own regularisation request',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }

  if (reqDoc.status !== 'PENDING') {
    throw new AppError('Regularisation request already decided', 409, ERROR_CODES.ALREADY_DECIDED);
  }

  let resultingSessionId = reqDoc.sessionId || null;

  if (decision === 'APPROVED') {
    if (reqDoc.sessionId) {
      const session = await AttendanceSession.findById(reqDoc.sessionId);
      if (!session) {
        throw new AppError('Linked attendance session not found', 404, ERROR_CODES.NOT_FOUND);
      }

      const newIn = reqDoc.requestedClockInAt || session.clockInAt;
      const newOut = reqDoc.requestedClockOutAt || session.clockOutAt;
      assertValidTimes(newIn, newOut, now);
      await assertNoOverlap(targetUserId, newIn, newOut, session._id);

      const before = {
        clockInAt: session.clockInAt,
        clockOutAt: session.clockOutAt,
        state: session.state,
        workedMinutes: session.workedMinutes,
      };
      const workedMinutes = computeSessionMinutes(newIn, newOut);

      session.clockInAt = newIn;
      session.clockOutAt = newOut;
      session.state = 'REGULARISED';
      session.workedMinutes = workedMinutes;
      session.clockInApproval = {
        status: 'APPROVED',
        decidedBy: actorId,
        decidedAt: now,
        remarks: remarks || 'Approved via regularisation',
      };
      if (newOut) {
        session.clockOutApproval = {
          status: 'APPROVED',
          decidedBy: actorId,
          decidedAt: now,
          remarks: remarks || 'Approved via regularisation',
        };
      }
      session.audit.push({
        action: 'REGULARISED',
        by: actorId,
        at: now,
        before,
        after: {
          clockInAt: newIn,
          clockOutAt: newOut,
          state: 'REGULARISED',
          workedMinutes,
        },
        note: remarks || reqDoc.reason,
      });
      await session.save();
      resultingSessionId = session._id;
    } else {
      const newIn = reqDoc.requestedClockInAt;
      const newOut = reqDoc.requestedClockOutAt;
      assertValidTimes(newIn, newOut, now);
      await assertNoOverlap(targetUserId, newIn, newOut, null);

      const workedMinutes = computeSessionMinutes(newIn, newOut);
      const created = await AttendanceSession.create({
        userId: targetUserId,
        roleSnapshot: targetRole,
        workDate: reqDoc.workDate,
        state: 'REGULARISED',
        source: 'REGULARISATION',
        clockInAt: newIn,
        clockOutAt: newOut,
        clockInPresence: 'UNKNOWN',
        clockOutPresence: newOut ? 'UNKNOWN' : null,
        clockInApproval: {
          status: 'APPROVED',
          decidedBy: actorId,
          decidedAt: now,
          remarks: remarks || 'Approved via regularisation',
        },
        clockOutApproval: newOut
          ? {
              status: 'APPROVED',
              decidedBy: actorId,
              decidedAt: now,
              remarks: remarks || 'Approved via regularisation',
            }
          : { status: 'NOT_REQUIRED' },
        workedMinutes,
        audit: [
          {
            action: 'REGULARISED_CREATED',
            by: actorId,
            at: now,
            before: null,
            after: {
              clockInAt: newIn,
              clockOutAt: newOut,
              state: 'REGULARISED',
              workedMinutes,
            },
            note: remarks || reqDoc.reason,
          },
        ],
      });
      resultingSessionId = created._id;
    }
  }

  const updatedReq = await RegularisationRequest.findOneAndUpdate(
    { _id: requestId, status: 'PENDING' },
    {
      $set: {
        status: decision,
        decidedBy: actorId,
        decidedAt: now,
        decisionRemarks: remarks,
        resultingSessionId,
      },
    },
    { new: true }
  );

  if (!updatedReq) {
    throw new AppError('Regularisation request already decided', 409, ERROR_CODES.ALREADY_DECIDED);
  }

  return updatedReq;
}

module.exports = {
  createRequest,
  listMyRequests,
  cancelMyRequest,
  listAdminRequests,
  decideRequest,
};
