const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const attendanceService = require('../services/attendance.service');
const attendanceApprovalService = require('../services/attendanceApproval.service');
const workingHoursService = require('../services/workingHours.service');

const listSessions = asyncHandler(async (req, res) => {
  const { items, meta } = await attendanceService.listAdminSessions(req.query);
  return sendSuccess(res, { message: 'Attendance sessions fetched', data: { items }, meta });
});

const getSessionById = asyncHandler(async (req, res) => {
  const session = await attendanceService.getSessionById(req.params.id);
  return sendSuccess(res, { message: 'Attendance session fetched', data: { session } });
});

const getLivePresence = asyncHandler(async (req, res) => {
  const presence = await attendanceService.getLivePresence(req.query.date);
  return sendSuccess(res, { message: 'Presence summary fetched', data: presence });
});

const listPendingApprovals = asyncHandler(async (req, res) => {
  const { items, meta } = await attendanceApprovalService.listPending(req.query);
  return sendSuccess(res, { message: 'Pending approvals fetched', data: { items }, meta });
});

const approvePunch = asyncHandler(async (req, res) => {
  const session = await attendanceApprovalService.decide({
    sessionId: req.params.id,
    punch: req.body.punch,
    decision: req.body.decision,
    remarks: req.body.remarks,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    message: `Clock-${req.body.punch.toLowerCase()} ${req.body.decision.toLowerCase()}`,
    data: { session },
  });
});

const getUserSummary = asyncHandler(async (req, res) => {
  const summary = await workingHoursService.getSummary({
    userId: req.params.userId,
    from: req.query.from,
    to: req.query.to,
  });
  return sendSuccess(res, { message: 'User working hours summary fetched', data: { summary } });
});

const exportCsv = asyncHandler(async (req, res) => {
  const buffer = await attendanceService.exportCsv(req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="attendance-export.csv"');
  return res.status(200).send(buffer);
});

module.exports = {
  listSessions,
  getSessionById,
  getLivePresence,
  listPendingApprovals,
  approvePunch,
  getUserSummary,
  exportCsv,
};
