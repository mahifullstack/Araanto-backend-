const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const presenceBoardService = require('../services/presenceBoard.service');

const getBoard = asyncHandler(async (req, res) => {
  const { date, isToday, totals, items, meta } = await presenceBoardService.getBoard(req.query);
  return sendSuccess(res, {
    message: 'Presence board fetched',
    data: { date, isToday, totals, items },
    meta,
  });
});

const getTotals = asyncHandler(async (req, res) => {
  const totals = await presenceBoardService.getTotals(req.query);
  return sendSuccess(res, { message: 'Presence totals fetched', data: totals });
});

const getHourSummaries = asyncHandler(async (req, res) => {
  const data = await presenceBoardService.getHourSummaries(req.query);
  return sendSuccess(res, { message: 'Hour summaries fetched', data });
});

const exportHoursCsv = asyncHandler(async (req, res) => {
  const buffer = await presenceBoardService.exportHoursCsv(req.query);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', 'attachment; filename="presence-hours.csv"');
  return res.status(200).send(buffer);
});

module.exports = {
  getBoard,
  getTotals,
  getHourSummaries,
  exportHoursCsv,
};
