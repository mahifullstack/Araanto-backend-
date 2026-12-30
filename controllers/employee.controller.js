const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const employeeService = require('../services/employee.service');
const payrollService = require('../services/payroll.service');

const listEmployees = asyncHandler(async (req, res) => {
  const { items, meta } = await employeeService.listEmployees(req.query);
  return sendSuccess(res, { message: 'Employees fetched', data: { items }, meta });
});

const getEmployeeById = asyncHandler(async (req, res) => {
  const employee = await employeeService.getEmployeeById(req.params.id);
  return sendSuccess(res, { message: 'Employee fetched', data: { employee } });
});

const createEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.createEmployee({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Employee created', data: { employee } });
});

const updateEmployee = asyncHandler(async (req, res) => {
  const employee = await employeeService.updateEmployee({
    id: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Employee updated', data: { employee } });
});

const getAttendanceSummary = asyncHandler(async (req, res) => {
  const month = req.query.month;
  const summary = await payrollService.getEmployeeAttendanceSummary(req.params.id, month);
  return sendSuccess(res, { message: 'Employee attendance summary fetched', data: summary });
});

module.exports = {
  listEmployees,
  getEmployeeById,
  createEmployee,
  updateEmployee,
  getAttendanceSummary,
};
