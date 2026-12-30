const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const approvalService = require('../services/approvals/approval.service');

const createRequest = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.createRequest({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Approval request created',
    data: { approvalRequest },
  });
});

const listRequests = asyncHandler(async (req, res) => {
  const items = await approvalService.listRequests({
    query: req.query,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: 'Approval requests fetched', data: { items } });
});

const getById = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.getRequestById({
    id: req.params.id,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: 'Approval request fetched', data: { approvalRequest } });
});

const cancel = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.cancelRequest({
    id: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Approval request cancelled', data: { approvalRequest } });
});

const approve = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.approveAndExecute({
    id: req.params.id,
    password: req.body.password,
    remarks: req.body.remarks,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: `Approval request ${approvalRequest.status.toLowerCase()}`, data: { approvalRequest } });
});

const reject = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.rejectRequest({
    id: req.params.id,
    remarks: req.body.remarks,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: 'Approval request rejected', data: { approvalRequest } });
});

const retry = asyncHandler(async (req, res) => {
  const approvalRequest = await approvalService.retryExecution({
    id: req.params.id,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: `Retry result: ${approvalRequest.status}`, data: { approvalRequest } });
});

module.exports = {
  createRequest,
  listRequests,
  getById,
  cancel,
  approve,
  reject,
  retry,
};
