const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const saleService = require('../services/sale.service');

const createSale = asyncHandler(async (req, res) => {
  const sale = await saleService.createSale({
    actor: req.user,
    payload: req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Sale created successfully',
    data: { sale },
  });
});

const listSales = asyncHandler(async (req, res) => {
  const result = await saleService.listSales({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Sales fetched successfully',
    data: { sales: result.sales },
    meta: result.meta,
  });
});

const getSaleById = asyncHandler(async (req, res) => {
  const sale = await saleService.getSaleById({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Sale fetched successfully',
    data: { sale },
  });
});

const updateSale = asyncHandler(async (req, res) => {
  const sale = await saleService.updateSale({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Sale updated successfully',
    data: { sale },
  });
});

const submitSale = asyncHandler(async (req, res) => {
  const sale = await saleService.submitSale({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Sale submitted successfully',
    data: { sale },
  });
});

const reviewSale = asyncHandler(async (req, res) => {
  const sale = await saleService.reviewSale({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Sale reviewed successfully',
    data: { sale },
  });
});

const returnSale = asyncHandler(async (req, res) => {
  const sale = await saleService.returnSale({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Sale returned successfully',
    data: { sale },
  });
});

const cancelSale = asyncHandler(async (req, res) => {
  const sale = await saleService.cancelSale({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Sale cancelled successfully',
    data: { sale },
  });
});

module.exports = {
  createSale,
  listSales,
  getSaleById,
  updateSale,
  submitSale,
  reviewSale,
  returnSale,
  cancelSale,
};
