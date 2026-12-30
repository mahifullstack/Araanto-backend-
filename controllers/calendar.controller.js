const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const calendarService = require('../services/calendar.service');

const listHolidays = asyncHandler(async (req, res) => {
  const items = await calendarService.listHolidays(req.query);
  return sendSuccess(res, { message: 'Holidays fetched', data: { items } });
});

const createHoliday = asyncHandler(async (req, res) => {
  const holiday = await calendarService.createHoliday(req.body);
  return sendSuccess(res, { statusCode: 201, message: 'Holiday created', data: { holiday } });
});

const updateHoliday = asyncHandler(async (req, res) => {
  const holiday = await calendarService.updateHoliday(req.params.id, req.body);
  return sendSuccess(res, { message: 'Holiday updated', data: { holiday } });
});

const listLeaveRecords = asyncHandler(async (req, res) => {
  const items = await calendarService.listLeaveRecords(req.query);
  return sendSuccess(res, { message: 'Leave records fetched', data: { items } });
});

const createLeaveRecord = asyncHandler(async (req, res) => {
  const leaveRecord = await calendarService.createLeaveRecord({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Leave record created',
    data: { leaveRecord },
  });
});

const voidLeaveRecord = asyncHandler(async (req, res) => {
  const leaveRecord = await calendarService.voidLeaveRecord({
    id: req.params.id,
    reason: req.body.reason,
    actorId: req.user.id,
  });
  return sendSuccess(res, { message: 'Leave record voided', data: { leaveRecord } });
});

module.exports = {
  listHolidays,
  createHoliday,
  updateHoliday,
  listLeaveRecords,
  createLeaveRecord,
  voidLeaveRecord,
};
