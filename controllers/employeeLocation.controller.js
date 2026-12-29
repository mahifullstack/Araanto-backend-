const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const employeeLocationService = require('../services/employeeLocation.service');

const listEmployeeLocations = asyncHandler(async (req, res) => {
  const employees = await employeeLocationService.listEmployeeLocations({ query: req.query });
  return sendSuccess(res, { message: 'Employee locations fetched', data: { employees } });
});

const getEmployeeLocation = asyncHandler(async (req, res) => {
  const employee = await employeeLocationService.getEmployeeLocation({
    viewerId: req.user.id,
    userId: req.params.userId,
  });
  return sendSuccess(res, { message: 'Employee location fetched', data: { employee } });
});

const getEmployeeHistory = asyncHandler(async (req, res) => {
  const history = await employeeLocationService.getEmployeeHistoryForAdmin({
    viewerId: req.user.id,
    userId: req.params.userId,
    dateStr: req.query.date,
  });
  return sendSuccess(res, { message: 'Employee location history fetched', data: history });
});

const getNearbyEngineers = asyncHandler(async (req, res) => {
  const result = await employeeLocationService.getNearbyEngineersForComplaint(req.params.id);
  return sendSuccess(res, { message: 'Nearby engineers fetched', data: result });
});

module.exports = {
  listEmployeeLocations,
  getEmployeeLocation,
  getEmployeeHistory,
  getNearbyEngineers,
};
