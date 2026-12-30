const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const videoSessionService = require('../services/video/videoSession.service');
const webhookService = require('../services/video/webhook.service');

const getConfig = asyncHandler(async (req, res) => {
  const data = await videoSessionService.getConfig(req.user.id);
  return sendSuccess(res, { message: 'Video call config fetched', data });
});

const getSlots = asyncHandler(async (_req, res) => {
  const data = await videoSessionService.getSlots();
  return sendSuccess(res, { message: 'Available slots fetched', data });
});

const createInstant = asyncHandler(async (req, res) => {
  const session = await videoSessionService.createInstantSession({
    customerId: req.user.id,
    body: req.body,
    actorId: req.user.id,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Instant video session ready', data: { session } });
});

const createScheduled = asyncHandler(async (req, res) => {
  const session = await videoSessionService.createScheduledSession({
    customerId: req.user.id,
    body: req.body,
    actorId: req.user.id,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Scheduled video session created', data: { session } });
});

const createInvite = asyncHandler(async (req, res) => {
  const session = await videoSessionService.createInviteSession({
    body: req.body,
    actorId: req.user.id,
    idempotencyKey: req.headers['idempotency-key'] || null,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Video call invitation sent', data: { session } });
});

const listMine = asyncHandler(async (req, res) => {
  const items = await videoSessionService.listMySessions(req.user.id);
  return sendSuccess(res, { message: 'My video sessions fetched', data: { items } });
});

const getById = asyncHandler(async (req, res) => {
  const isCustomer = req.user.role === 'CUSTOMER';
  const session = isCustomer
    ? await videoSessionService.getMySessionById(req.user.id, req.params.id)
    : await videoSessionService.getStaffSessionById(req.params.id);
  return sendSuccess(res, { message: 'Video session fetched', data: { session } });
});

const cancel = asyncHandler(async (req, res) => {
  const session = await videoSessionService.cancelSession({
    id: req.params.id,
    customerId: req.user.role === 'CUSTOMER' ? req.user.id : null,
    reason: req.body.reason,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Video session cancelled', data: { session } });
});

const listStaff = asyncHandler(async (req, res) => {
  const { items, meta } = await videoSessionService.listStaffSessions(req.query);
  return sendSuccess(res, { message: 'Video sessions fetched', data: { items }, meta });
});

const updateStatus = asyncHandler(async (req, res) => {
  const session = await videoSessionService.updateStatusByStaff({
    id: req.params.id,
    status: req.body.status,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'Video session status updated', data: { session } });
});

const confirmProviderCancel = asyncHandler(async (req, res) => {
  const session = await videoSessionService.confirmProviderCancel({
    id: req.params.id,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Provider cancellation confirmed', data: { session } });
});

const listUnmatchedWebhooks = asyncHandler(async (_req, res) => {
  const items = await webhookService.listUnmatchedEvents();
  return sendSuccess(res, { message: 'Unmatched webhook events fetched', data: { items } });
});

const linkWebhook = asyncHandler(async (req, res) => {
  const data = await webhookService.linkWebhookEvent({
    eventId: req.params.id,
    sessionId: req.body.sessionId,
  });
  return sendSuccess(res, { message: 'Webhook event linked', data });
});

module.exports = {
  getConfig,
  getSlots,
  createInstant,
  createScheduled,
  createInvite,
  listMine,
  getById,
  cancel,
  listStaff,
  updateStatus,
  confirmProviderCancel,
  listUnmatchedWebhooks,
  linkWebhook,
};
