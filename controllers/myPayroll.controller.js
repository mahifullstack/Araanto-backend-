const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const employeeService = require('../services/employee.service');
const payrollService = require('../services/payroll.service');
const { generatePayslipPdfBuffer } = require('../services/payslipPdf.service');

const getMyProfile = asyncHandler(async (req, res) => {
  const employee = await employeeService.getEmployeeByUserId(req.user.id);
  return sendSuccess(res, { message: 'My employee profile fetched', data: { employee } });
});

const listMyPayslips = asyncHandler(async (req, res) => {
  const items = await payrollService.listMyPublishedPayslips(req.user.id);
  return sendSuccess(res, { message: 'My payslips fetched', data: { items } });
});

const downloadMyPayslipPdf = asyncHandler(async (req, res) => {
  if (!env.PAYSLIP_ENABLED) {
    throw new AppError('Payslip PDF generation is disabled', 403, ERROR_CODES.FEATURE_DISABLED);
  }
  const slip = await payrollService.getPayslipForDownload({
    payslipId: req.params.id,
    userId: req.user.id,
    isAdmin: false,
  });
  const pdf = await generatePayslipPdfBuffer(slip);
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="payslip-${slip.month}.pdf"`);
  return res.status(200).send(pdf);
});

module.exports = {
  getMyProfile,
  listMyPayslips,
  downloadMyPayslipPdf,
};
