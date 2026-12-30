const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const attendanceService = require('../services/attendance.service');
const workingHoursService = require('../services/workingHours.service');

const getToday = asyncHandler(async (req, res) => {
  const data = await attendanceService.getToday(req.user.id);
  return sendSuccess(res, { message: 'Today attendance fetched', data });
});

const clockIn = asyncHandler(async (req, res) => {
  const result = await attendanceService.clockIn({
    userId: req.user.id,
    role: req.user.role,
    body: req.body,
  });
  return sendSuccess(res, {
    statusCode: result.idempotent ? 200 : 201,
    message: result.idempotent ? 'Already clocked in (idempotent)' : 'Clocked in successfully',
    data: { session: result.session, idempotent: result.idempotent },
  });
});

const clockOut = asyncHandler(async (req, res) => {
  const result = await attendanceService.clockOut({
    userId: req.user.id,
    role: req.user.role,
    body: req.body,
  });
  return sendSuccess(res, {
    message: result.idempotent ? 'Already clocked out (idempotent)' : 'Clocked out successfully',
    data: { session: result.session, idempotent: result.idempotent },
  });
});

const listMySessions = asyncHandler(async (req, res) => {
  const { items, meta } = await attendanceService.listMySessions(req.user.id, req.query);
  return sendSuccess(res, { message: 'Attendance history fetched', data: { items }, meta });
});

const getMySummary = asyncHandler(async (req, res) => {
  const summary = await workingHoursService.getSummary({
    userId: req.user.id,
    from: req.query.from,
    to: req.query.to,
  });
  return sendSuccess(res, { message: 'Working hours summary fetched', data: { summary } });
});

module.exports = {
  getToday,
  clockIn,
  clockOut,
  listMySessions,
  getMySummary,
};
