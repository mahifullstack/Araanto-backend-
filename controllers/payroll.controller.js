const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const payrollService = require('../services/payroll.service');
const { generatePayslipPdfBuffer } = require('../services/payslipPdf.service');

const listPolicies = asyncHandler(async (_req, res) => {
  const items = await payrollService.listPolicies();
  return sendSuccess(res, { message: 'Payroll policies fetched', data: { items } });
});

const createPolicy = asyncHandler(async (req, res) => {
  const policy = await payrollService.createPolicy({ body: req.body, actorId: req.user.id });
  return sendSuccess(res, { statusCode: 201, message: 'Payroll policy created', data: { policy } });
});

const createRun = asyncHandler(async (req, res) => {
  const run = await payrollService.createRun({ month: req.body.month, actorId: req.user.id });
  return sendSuccess(res, { statusCode: 201, message: 'Payroll run created', data: { run } });
});

const listRuns = asyncHandler(async (req, res) => {
  const { items, meta } = await payrollService.listRuns(req.query);
  return sendSuccess(res, { message: 'Payroll runs fetched', data: { items }, meta });
});

const getRunById = asyncHandler(async (req, res) => {
  const run = await payrollService.getRunById(req.params.id);
  return sendSuccess(res, { message: 'Payroll run fetched', data: { run } });
});

const calculateRun = asyncHandler(async (req, res) => {
  const run = await payrollService.calculateRun({ runId: req.params.id, actorId: req.user.id });
  return sendSuccess(res, { message: 'Payroll run calculated', data: { run } });
});

const submitReview = asyncHandler(async (req, res) => {
  const run = await payrollService.submitReview({ runId: req.params.id, actorId: req.user.id });
  return sendSuccess(res, { message: 'Payroll run submitted for review', data: { run } });
});

const finalizeRun = asyncHandler(async (req, res) => {
  const run = await payrollService.finalizeRun({ runId: req.params.id, actorId: req.user.id });
  return sendSuccess(res, { message: 'Payroll run finalized', data: { run } });
});

const reopenRun = asyncHandler(async (req, res) => {
  const run = await payrollService.reopenRun({
    runId: req.params.id,
    reason: req.body.reason,
    actorId: req.user.id,
    actorRole: req.user.role,
  });
  return sendSuccess(res, { message: 'Payroll run reopened', data: { run } });
});

const listPayslipsByRun = asyncHandler(async (req, res) => {
  const items = await payrollService.listPayslipsByRun(req.params.id);
  return sendSuccess(res, { message: 'Payslips fetched', data: { items } });
});

const addAdjustment = asyncHandler(async (req, res) => {
  const payslip = await payrollService.addAdjustment({
    payslipId: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Adjustment added to payslip', data: { payslip } });
});

const updatePaymentStatus = asyncHandler(async (req, res) => {
  const payslip = await payrollService.updatePaymentStatus({
    payslipId: req.params.id,
    body: req.body,
  });
  return sendSuccess(res, { message: 'Payment status updated', data: { payslip } });
});

const downloadPayslipPdf = asyncHandler(async (req, res) => {
  if (!env.PAYSLIP_ENABLED) {
    throw new AppError('Payslip PDF generation is disabled', 403, ERROR_CODES.FEATURE_DISABLED);
  }
  const slip = await payrollService.getPayslipForDownload({
    payslipId: req.params.id,
    userId: req.user.id,
    isAdmin: true,
  });
  const pdf = await generatePayslipPdfBuffer(slip);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="payslip-${slip.month}.pdf"`);
  return res.status(200).send(pdf);
});

const exportRunCsv = asyncHandler(async (req, res) => {
  const buffer = await payrollService.exportRunCsv(req.params.id);
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="payroll-run-${req.params.id}.csv"`);
  return res.status(200).send(buffer);
});

module.exports = {
  listPolicies,
  createPolicy,
  createRun,
  listRuns,
  getRunById,
  calculateRun,
  submitReview,
  finalizeRun,
  reopenRun,
  listPayslipsByRun,
  addAdjustment,
  updatePaymentStatus,
  downloadPayslipPdf,
  exportRunCsv,
};
