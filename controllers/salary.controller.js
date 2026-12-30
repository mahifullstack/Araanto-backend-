const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const payrollService = require('../services/payroll.service');

const listSalaryStructures = asyncHandler(async (req, res) => {
  const items = await payrollService.listSalaryStructures(req.params.id);
  return sendSuccess(res, { message: 'Salary structures fetched', data: { items } });
});

const createSalaryStructure = asyncHandler(async (req, res) => {
  const structure = await payrollService.createSalaryStructure({
    employeeId: req.params.id,
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Salary structure created',
    data: { structure },
  });
});

module.exports = {
  listSalaryStructures,
  createSalaryStructure,
};
