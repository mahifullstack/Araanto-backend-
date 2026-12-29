const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const closureService = require('../services/closure.service');

const closeByCustomer = asyncHandler(async (req, res) => {
  const ticket = await closureService.closeByCustomer({
    actor: req.user,
    complaintId: req.params.id,
    remarks: req.body.remarks || '',
  });
  return sendSuccess(res, {
    message: 'Ticket closed successfully',
    data: { complaint: ticket },
  });
});

const reopenByCustomer = asyncHandler(async (req, res) => {
  const ticket = await closureService.reopenTicket({
    actor: req.user,
    complaintId: req.params.id,
    reason: req.body.reason,
    isCustomer: true,
  });
  return sendSuccess(res, {
    message: 'Ticket reopened successfully',
    data: { complaint: ticket },
  });
});

const closeByAdmin = asyncHandler(async (req, res) => {
  const ticket = await closureService.closeByAdmin({
    actor: req.user,
    complaintId: req.params.id,
    remarks: req.body.remarks,
  });
  return sendSuccess(res, {
    message: 'Ticket closed successfully',
    data: { complaint: ticket },
  });
});

const reopenByAdmin = asyncHandler(async (req, res) => {
  const ticket = await closureService.reopenTicket({
    actor: req.user,
    complaintId: req.params.id,
    reason: req.body.reason,
    isCustomer: false,
  });
  return sendSuccess(res, {
    message: 'Ticket reopened successfully',
    data: { complaint: ticket },
  });
});

const updateClosureControl = asyncHandler(async (req, res) => {
  const result = await closureService.updateClosureControl({
    actor: req.user,
    complaintId: req.params.id,
    adminClosureRequired: req.body.adminClosureRequired,
  });
  return sendSuccess(res, {
    message: 'Closure control updated',
    data: result,
  });
});

const listPendingClosure = asyncHandler(async (req, res) => {
  const result = await closureService.listPendingClosure({ query: req.query });
  return sendSuccess(res, {
    message: 'Pending closure tickets fetched',
    data: { tickets: result.tickets },
    meta: result.meta,
  });
});

const getClosureHistory = asyncHandler(async (req, res) => {
  const history = await closureService.getClosureHistory({ complaintId: req.params.id });
  return sendSuccess(res, {
    message: 'Closure history fetched',
    data: history,
  });
});

module.exports = {
  closeByCustomer,
  reopenByCustomer,
  closeByAdmin,
  reopenByAdmin,
  updateClosureControl,
  listPendingClosure,
  getClosureHistory,
};
