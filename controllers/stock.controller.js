const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const stockService = require('../services/stock.service');
const stockAlertService = require('../services/stockAlert.service');

const postOpening = asyncHandler(async (req, res) => {
  const movements = await stockService.postOpening({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Opening stock posted', data: { movements } });
});

const postInward = asyncHandler(async (req, res) => {
  const movements = await stockService.postInward({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Inward stock posted', data: { movements } });
});

const postOutward = asyncHandler(async (req, res) => {
  const movements = await stockService.postOutward({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Outward stock posted', data: { movements } });
});

const postTransfer = asyncHandler(async (req, res) => {
  const movements = await stockService.postTransfer({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Stock transferred', data: { movements } });
});

const postAdjustment = asyncHandler(async (req, res) => {
  const movements = await stockService.postAdjustment({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Stock adjustment posted', data: { movements } });
});

const reverseMovement = asyncHandler(async (req, res) => {
  const movement = await stockService.reverseMovement({
    actor: req.user,
    movementId: req.params.id,
    reason: req.body.reason,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Movement reversed', data: { movement } });
});

const listBalances = asyncHandler(async (req, res) => {
  const result = await stockService.listBalances({ query: req.query });
  return sendSuccess(res, { message: 'Stock balances fetched', data: { balances: result.balances }, meta: result.meta });
});

const listMovements = asyncHandler(async (req, res) => {
  const result = await stockService.listMovements({ query: req.query });
  return sendSuccess(res, { message: 'Stock movements fetched', data: { movements: result.movements }, meta: result.meta });
});

const getAlerts = asyncHandler(async (_req, res) => {
  const alerts = await stockAlertService.getStockAlerts();
  return sendSuccess(res, { message: 'Stock alerts fetched', data: { alerts } });
});

const getEngineerStock = asyncHandler(async (req, res) => {
  const result = await stockService.listBalances({
    query: { holderType: 'ENGINEER', holderId: req.user.id, limit: 100 },
  });
  return sendSuccess(res, { message: 'Engineer stock fetched', data: { balances: result.balances } });
});

module.exports = {
  postOpening,
  postInward,
  postOutward,
  postTransfer,
  postAdjustment,
  reverseMovement,
  listBalances,
  listMovements,
  getAlerts,
  getEngineerStock,
};
