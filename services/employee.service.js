const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateEmployeeCode } = require('../utils/sequence');
const User = require('../models/User');
const { Employee } = require('../models/Employee');

async function assertNoManagerCycle(employeeId, reportingManagerId) {
  if (!reportingManagerId) return;
  if (employeeId && String(employeeId) === String(reportingManagerId)) {
    throw new AppError(
      'An employee cannot be their own reporting manager',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const visited = new Set(employeeId ? [String(employeeId)] : []);
  let cursor = await Employee.findById(reportingManagerId).select('reportingManagerId').lean();
  if (!cursor) {
    throw new AppError('Reporting manager not found', 404, ERROR_CODES.NOT_FOUND);
  }
  let depth = 0;
  while (cursor && cursor.reportingManagerId && depth < 50) {
    const mgrId = String(cursor.reportingManagerId);
    if (visited.has(mgrId)) {
      throw new AppError(
        'Circular reporting manager hierarchy is not allowed',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    visited.add(mgrId);
    cursor = await Employee.findById(mgrId).select('reportingManagerId').lean();
    depth += 1;
  }
}

async function listEmployees(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.employmentStatus) filter.employmentStatus = query.employmentStatus;
  if (query.departmentId) filter.departmentId = query.departmentId;
  if (query.designationId) filter.designationId = query.designationId;

  const [items, total] = await Promise.all([
    Employee.find(filter)
      .populate('userId', 'name mobile email role status')
      .populate('departmentId', 'name')
      .populate('designationId', 'name')
      .populate('shiftId', 'name startTime endTime fullDayMinutes halfDayMinutes weeklyOffs')
      .populate({
        path: 'reportingManagerId',
        select: 'employeeCode userId',
        populate: { path: 'userId', select: 'name role' },
      })
      .sort({ employeeCode: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Employee.countDocuments(filter),
  ]);

  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
}

async function getEmployeeById(id) {
  const emp = await Employee.findById(id)
    .populate('userId', 'name mobile email role status')
    .populate('departmentId', 'name')
    .populate('designationId', 'name')
    .populate('shiftId')
    .populate({
      path: 'reportingManagerId',
      select: 'employeeCode userId',
      populate: { path: 'userId', select: 'name role' },
    })
    .lean();
  if (!emp) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);
  return emp;
}

async function getEmployeeByUserId(userId) {
  const emp = await Employee.findOne({ userId })
    .populate('userId', 'name mobile email role status')
    .populate('departmentId', 'name')
    .populate('designationId', 'name')
    .populate('shiftId')
    .lean();
  if (!emp) throw new AppError('Employee profile not found', 404, ERROR_CODES.NOT_FOUND);
  return emp;
}

async function createEmployee({ body, actorId }) {
  const user = await User.findById(body.userId).select('role').lean();
  if (!user) throw new AppError('User not found', 404, ERROR_CODES.NOT_FOUND);
  if (user.role === ROLES.CUSTOMER) {
    throw new AppError('Cannot create employee profile for a customer user', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (body.exitDate && body.exitDate < body.joiningDate) {
    throw new AppError('exitDate cannot be before joiningDate', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  await assertNoManagerCycle(null, body.reportingManagerId);

  const existing = await Employee.findOne({ userId: body.userId }).lean();
  if (existing) {
    throw new AppError('Employee profile already exists for this user', 409, ERROR_CODES.DUPLICATE_RESOURCE);
  }

  const employeeCode = await generateEmployeeCode();
  return Employee.create({
    ...body,
    employeeCode,
    history: [{ action: 'CREATED', by: actorId, at: new Date(), note: 'Employee profile created' }],
  });
}

async function updateEmployee({ id, body, actorId }) {
  const emp = await Employee.findById(id);
  if (!emp) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);

  const nextJoin = body.joiningDate || emp.joiningDate;
  const nextExit = body.exitDate !== undefined ? body.exitDate : emp.exitDate;
  if (nextExit && nextExit < nextJoin) {
    throw new AppError('exitDate cannot be before joiningDate', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (body.reportingManagerId !== undefined) {
    await assertNoManagerCycle(emp._id, body.reportingManagerId);
    emp.reportingManagerId = body.reportingManagerId;
  }

  const fields = [
    'departmentId',
    'designationId',
    'joiningDate',
    'exitDate',
    'employmentStatus',
    'workLocation',
    'baseLocation',
    'shiftId',
  ];
  for (const f of fields) {
    if (body[f] !== undefined) emp[f] = body[f];
  }
  if (body.contact) {
    emp.contact = { ...(emp.contact?.toObject?.() || emp.contact || {}), ...body.contact };
  }
  emp.history.push({
    action: 'UPDATED',
    by: actorId,
    at: new Date(),
    note: body.note || 'Profile updated',
  });
  await emp.save();
  return emp;
}

module.exports = {
  listEmployees,
  getEmployeeById,
  getEmployeeByUserId,
  createEmployee,
  updateEmployee,
};
