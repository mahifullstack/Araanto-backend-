const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const regularisationService = require('../services/regularisation.service');

const createRequest = asyncHandler(async (req, res) => {
  const request = await regularisationService.createRequest({
    userId: req.user.id,
    body: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Regularisation request submitted',
    data: { request },
  });
});

const listMyRequests = asyncHandler(async (req, res) => {
  const { items, meta } = await regularisationService.listMyRequests(req.user.id, req.query);
  return sendSuccess(res, { message: 'Regularisation requests fetched', data: { items }, meta });
});

const cancelMyRequest = asyncHandler(async (req, res) => {
  const request = await regularisationService.cancelMyRequest(req.user.id, req.params.id);
  return sendSuccess(res, { message: 'Regularisation request cancelled', data: { request } });
});

const listAdminRequests = asyncHandler(async (req, res) => {
  const { items, meta } = await regularisationService.listAdminRequests(req.query);
  return sendSuccess(res, { message: 'Regularisation requests fetched', data: { items }, meta });
});

const decideRequest = asyncHandler(async (req, res) => {
  const request = await regularisationService.decideRequest({
    requestId: req.params.id,
    decision: req.body.decision,
    remarks: req.body.remarks,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    message: `Regularisation request ${req.body.decision.toLowerCase()}`,
    data: { request },
  });
});

module.exports = {
  createRequest,
  listMyRequests,
  cancelMyRequest,
  listAdminRequests,
  decideRequest,
};
