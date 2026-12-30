const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { Holiday } = require('../models/Holiday');
const { LeaveRecord } = require('../models/LeaveRecord');

function getMonthDates(month) {
  const [y, m] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const dates = [];
  for (let d = 1; d <= daysInMonth; d += 1) {
    dates.push(`${month}-${String(d).padStart(2, '0')}`);
  }
  return { dates, daysInMonth, from: dates[0], to: dates[dates.length - 1] };
}

function getDayOfWeekUtc(dateStr) {
  const [y, m, d] = dateStr.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0=Sun..6=Sat
}

async function listHolidays(query = {}) {
  const filter = {};
  if (query.month) {
    const { from, to } = getMonthDates(query.month);
    filter.date = { $gte: from, $lte: to };
  }
  return Holiday.find(filter).sort({ date: 1 }).lean();
}

async function createHoliday(body) {
  try {
    return await Holiday.create(body);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('A holiday already exists on this date', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function updateHoliday(id, body) {
  const doc = await Holiday.findByIdAndUpdate(id, { $set: body }, { new: true, runValidators: true });
  if (!doc) throw new AppError('Holiday not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

async function listLeaveRecords(query = {}) {
  const filter = {};
  if (query.employeeId) filter.employeeId = query.employeeId;
  if (query.isVoid === 'true') filter.isVoid = true;
  if (query.isVoid === 'false') filter.isVoid = false;
  if (query.month) {
    const { from, to } = getMonthDates(query.month);
    filter.date = { $gte: from, $lte: to };
  }
  return LeaveRecord.find(filter)
    .populate({ path: 'employeeId', select: 'employeeCode userId', populate: { path: 'userId', select: 'name' } })
    .sort({ date: -1 })
    .lean();
}

async function createLeaveRecord({ body, actorId }) {
  try {
    return await LeaveRecord.create({
      ...body,
      enteredBy: actorId,
      isVoid: false,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'An active leave record already exists for this employee on this date',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function voidLeaveRecord({ id, reason, actorId }) {
  const doc = await LeaveRecord.findOneAndUpdate(
    { _id: id, isVoid: false },
    { $set: { isVoid: true, voidReason: reason, voidedBy: actorId, voidedAt: new Date() } },
    { new: true }
  );
  if (!doc) {
    const exists = await LeaveRecord.findById(id).lean();
    if (!exists) throw new AppError('Leave record not found', 404, ERROR_CODES.NOT_FOUND);
    throw new AppError('Leave record is already voided', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  return doc;
}

module.exports = {
  getMonthDates,
  getDayOfWeekUtc,
  listHolidays,
  createHoliday,
  updateHoliday,
  listLeaveRecords,
  createLeaveRecord,
  voidLeaveRecord,
};
