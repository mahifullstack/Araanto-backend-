const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const ledgerService = require('../services/ledger.service');

const getStatement = asyncHandler(async (req, res) => {
  const statement = await ledgerService.getCustomerStatement({
    customerId: req.params.id,
    from: req.query.from,
    to: req.query.to,
  });
  return sendSuccess(res, { message: 'Customer ledger fetched', data: { statement } });
});
const setOpeningBalance = asyncHandler(async (req, res) => {
  const entry = await ledgerService.setOpeningBalance({
    actor: req.user,
    customerId: req.params.id,
    ...req.body,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Opening balance set', data: { entry } });
});
const postAdjustment = asyncHandler(async (req, res) => {
  const entry = await ledgerService.postAdjustment({
    actor: req.user,
    customerId: req.params.id,
    ...req.body,
    idempotencyKey: req.headers['idempotency-key'],
  });
  return sendSuccess(res, { statusCode: 201, message: 'Ledger adjustment posted', data: { entry } });
});

module.exports = { getStatement, setOpeningBalance, postAdjustment };
