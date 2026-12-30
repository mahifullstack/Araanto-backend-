const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { toCsvBuffer } = require('../utils/spreadsheet');
const { Employee } = require('../models/Employee');
const { Shift } = require('../models/Shift');
const { Holiday } = require('../models/Holiday');
const { LeaveRecord } = require('../models/LeaveRecord');
const { AttendanceSession } = require('../models/AttendanceSession');
const { RegularisationRequest } = require('../models/RegularisationRequest');
const { PayrollPolicy } = require('../models/PayrollPolicy');
const { SalaryStructure } = require('../models/SalaryStructure');
const { PayrollRun } = require('../models/PayrollRun');
const { Payslip } = require('../models/Payslip');
const { getApprovedAttendance } = require('./workingHours.service');
const { getMonthDates } = require('./calendar.service');
const { classifyMonth } = require('./timeRules.service');
const { calculatePayslip } = require('./payrollCalculator.service');

async function getPolicyForMonth(month) {
  return PayrollPolicy.findOne({ effectiveFrom: { $lte: month } })
    .sort({ effectiveFrom: -1 })
    .lean();
}

async function listPolicies() {
  return PayrollPolicy.find({}).sort({ effectiveFrom: -1 }).lean();
}

async function createPolicy({ body, actorId }) {
  try {
    return await PayrollPolicy.create({ ...body, createdBy: actorId });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        `A payroll policy already exists for ${body.effectiveFrom}`,
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function listSalaryStructures(employeeId) {
  return SalaryStructure.find({ employeeId }).sort({ effectiveFrom: -1 }).lean();
}

async function createSalaryStructure({ employeeId, body, actorId }) {
  const emp = await Employee.findById(employeeId).select('userId').lean();
  if (!emp) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);
  if (String(emp.userId) === String(actorId)) {
    throw new AppError('You cannot edit your own salary structure', 403, ERROR_CODES.SELF_APPROVAL_DENIED);
  }
  try {
    return await SalaryStructure.create({
      employeeId,
      effectiveFrom: body.effectiveFrom,
      components: body.components,
      createdBy: actorId,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'A salary structure already exists for this effectiveFrom date',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function getEmployeeAttendanceSummary(employeeId, month) {
  const emp = await Employee.findById(employeeId).populate('shiftId').lean();
  if (!emp) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);
  const { from, to } = getMonthDates(month);
  const policy = await getPolicyForMonth(month);
  const [approved, holidays, leaves] = await Promise.all([
    getApprovedAttendance(emp.userId, from, to),
    Holiday.find({ date: { $gte: from, $lte: to } }).lean(),
    LeaveRecord.find({ employeeId: emp._id, date: { $gte: from, $lte: to }, isVoid: false }).lean(),
  ]);
  const classification = classifyMonth({
    month,
    employee: emp,
    shift: emp.shiftId || null,
    policy,
    attendanceSessions: approved.sessions,
    holidays,
    leaveRecords: leaves,
  });
  return { month, employeeId: String(emp._id), ...classification };
}

async function createRun({ month, actorId }) {
  const policy = await getPolicyForMonth(month);
  if (!policy) {
    throw new AppError(
      `No payroll policy found effective for ${month}`,
      409,
      ERROR_CODES.PAYROLL_POLICY_MISSING
    );
  }
  try {
    return await PayrollRun.create({
      month,
      status: 'DRAFT',
      policySnapshot: policy,
      preparedBy: actorId,
      auditLog: [{ action: 'CREATED', by: actorId, at: new Date(), note: `Draft run for ${month}` }],
      version: 1,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(`Payroll run for ${month} already exists`, 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function listRuns(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.month) filter.month = query.month;
  const [items, total] = await Promise.all([
    PayrollRun.find(filter)
      .populate('preparedBy', 'name role')
      .populate('finalizedBy', 'name role')
      .sort({ month: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    PayrollRun.countDocuments(filter),
  ]);
  return { items, meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 } };
}

async function getRunById(id) {
  const run = await PayrollRun.findById(id)
    .populate('preparedBy', 'name role')
    .populate('finalizedBy', 'name role')
    .lean();
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  return run;
}

async function calculateRun({ runId, actorId }) {
  const run = await PayrollRun.findById(runId);
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  if (run.status === 'FINALIZED') {
    throw new AppError('Finalized payroll run is locked', 409, ERROR_CODES.PAYROLL_LOCKED);
  }

  const { from, to } = getMonthDates(run.month);
  const policy = run.policySnapshot || (await getPolicyForMonth(run.month));
  if (!policy) {
    throw new AppError('Payroll policy missing', 409, ERROR_CODES.PAYROLL_POLICY_MISSING);
  }

  const [employees, holidays, leaves] = await Promise.all([
    Employee.find({
      joiningDate: { $lte: to },
      $or: [{ exitDate: null }, { exitDate: { $gte: from } }],
    })
      .populate('userId', 'name mobile role')
      .populate('shiftId')
      .lean(),
    Holiday.find({ date: { $gte: from, $lte: to } }).lean(),
    LeaveRecord.find({ date: { $gte: from, $lte: to }, isVoid: false }).lean(),
  ]);

  const leavesByEmp = new Map();
  for (const l of leaves) {
    const k = String(l.employeeId);
    if (!leavesByEmp.has(k)) leavesByEmp.set(k, []);
    leavesByEmp.get(k).push(l);
  }

  const warnings = [];
  for (const emp of employees) {
    const uid = emp.userId?._id || emp.userId;
    const [pendingApprovals, incompleteSessions, pendingRegs, structure, approved] = await Promise.all([
      AttendanceSession.countDocuments({
        userId: uid,
        workDate: { $gte: from, $lte: to },
        $or: [
          { 'clockInApproval.status': 'PENDING' },
          { 'clockOutApproval.status': 'PENDING' },
        ],
      }),
      AttendanceSession.countDocuments({
        userId: uid,
        workDate: { $gte: from, $lte: to },
        state: 'INCOMPLETE',
      }),
      RegularisationRequest.countDocuments({
        userId: uid,
        workDate: { $gte: from, $lte: to },
        status: 'PENDING',
      }),
      SalaryStructure.findOne({ employeeId: emp._id, effectiveFrom: { $lte: to } })
        .sort({ effectiveFrom: -1 })
        .lean(),
      getApprovedAttendance(uid, from, to),
    ]);

    if (!emp.shiftId) {
      warnings.push({
        code: 'MISSING_SHIFT',
        message: `${emp.employeeCode} has no shift assigned`,
        employeeId: emp._id,
        blocking: false,
      });
    }
    if (!structure) {
      warnings.push({
        code: 'MISSING_SALARY_STRUCTURE',
        message: `${emp.employeeCode} has no salary structure effective for ${run.month}`,
        employeeId: emp._id,
        blocking: true,
      });
    }
    if (pendingApprovals > 0) {
      warnings.push({
        code: 'PENDING_ATTENDANCE_APPROVAL',
        message: `${emp.employeeCode} has ${pendingApprovals} pending attendance approval(s)`,
        employeeId: emp._id,
        blocking: false,
      });
    }
    if (incompleteSessions > 0) {
      warnings.push({
        code: 'INCOMPLETE_ATTENDANCE',
        message: `${emp.employeeCode} has ${incompleteSessions} INCOMPLETE attendance session(s)`,
        employeeId: emp._id,
        blocking: false,
      });
    }
    if (pendingRegs > 0) {
      warnings.push({
        code: 'PENDING_REGULARISATION',
        message: `${emp.employeeCode} has ${pendingRegs} pending regularisation(s)`,
        employeeId: emp._id,
        blocking: false,
      });
    }

    const { days, time } = classifyMonth({
      month: run.month,
      employee: emp,
      shift: emp.shiftId || null,
      policy,
      attendanceSessions: approved.sessions,
      holidays,
      leaveRecords: leavesByEmp.get(String(emp._id)) || [],
    });

    const existingSlip = await Payslip.findOne({ runId: run._id, employeeId: emp._id }).lean();
    const existingAdjustments = existingSlip?.adjustments || [];

    const calc = calculatePayslip({
      structure,
      policy,
      days,
      time,
      adjustments: existingAdjustments,
    });

    if (calc.isNegativeNet) {
      warnings.push({
        code: 'NEGATIVE_NET',
        message: `${emp.employeeCode} has negative net pay`,
        employeeId: emp._id,
        blocking: true,
      });
    }

    await Payslip.findOneAndUpdate(
      { runId: run._id, employeeId: emp._id },
      {
        $set: {
          userId: uid,
          month: run.month,
          snapshot: {
            employeeCode: emp.employeeCode,
            employeeName: emp.userId?.name || '',
            mobile: emp.userId?.mobile || '',
            role: emp.userId?.role || '',
            joiningDate: emp.joiningDate,
            exitDate: emp.exitDate,
            structure: structure ? { effectiveFrom: structure.effectiveFrom, components: structure.components } : null,
          },
          days,
          time,
          lines: calc.lines,
          grossPaise: calc.grossPaise,
          deductionPaise: calc.deductionPaise,
          netPaise: calc.netPaise,
        },
        $setOnInsert: { adjustments: existingAdjustments, paymentStatus: 'PENDING', isPublished: false },
      },
      { upsert: true, new: true }
    );
  }

  run.warnings = warnings;
  run.version += 1;
  run.auditLog.push({ action: 'CALCULATED', by: actorId, at: new Date(), note: `${employees.length} employees calculated` });
  await run.save();
  return run;
}

async function submitReview({ runId, actorId }) {
  const run = await PayrollRun.findById(runId).lean();
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  const updated = await PayrollRun.findOneAndUpdate(
    { _id: runId, status: 'DRAFT', version: run.version },
    {
      $set: { status: 'REVIEW' },
      $inc: { version: 1 },
      $push: { auditLog: { action: 'SUBMITTED_REVIEW', by: actorId, at: new Date() } },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Payroll run cannot be submitted for review', 409, ERROR_CODES.PAYROLL_LOCKED);
  return updated;
}

async function finalizeRun({ runId, actorId }) {
  const run = await PayrollRun.findById(runId).lean();
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  if (run.status === 'FINALIZED') {
    throw new AppError('Payroll run is already finalized', 409, ERROR_CODES.PAYROLL_LOCKED);
  }
  const hasBlockers = (run.warnings || []).some((w) => w.blocking);
  if (hasBlockers) {
    throw new AppError(
      'Cannot finalize payroll run while blocking warnings exist',
      409,
      ERROR_CODES.PAYROLL_HAS_BLOCKERS
    );
  }

  // Atomic optimistic lock using version so two concurrent finalize calls never both win
  const now = new Date();
  const updated = await PayrollRun.findOneAndUpdate(
    { _id: runId, status: { $in: ['DRAFT', 'REVIEW'] }, version: run.version },
    {
      $set: { status: 'FINALIZED', finalizedBy: actorId, finalizedAt: now },
      $inc: { version: 1 },
      $push: { auditLog: { action: 'FINALIZED', by: actorId, at: now } },
    },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Payroll run was already modified or finalized', 409, ERROR_CODES.PAYROLL_LOCKED);
  }

  await Payslip.updateMany({ runId: updated._id }, { $set: { isPublished: true } });
  return updated;
}

async function reopenRun({ runId, reason, actorId, actorRole }) {
  if (actorRole !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only SUPER_ADMIN can reopen a finalized payroll run', 403, ERROR_CODES.FORBIDDEN);
  }
  const run = await PayrollRun.findById(runId).lean();
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  if (run.status !== 'FINALIZED') {
    throw new AppError('Only finalized runs can be reopened', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  const paidCount = await Payslip.countDocuments({ runId: run._id, paymentStatus: 'PAID' });
  if (paidCount > 0) {
    throw new AppError(
      'Cannot reopen payroll run because one or more payslips are already PAID',
      409,
      ERROR_CODES.PAYROLL_LOCKED
    );
  }

  const now = new Date();
  const updated = await PayrollRun.findOneAndUpdate(
    { _id: runId, status: 'FINALIZED', version: run.version },
    {
      $set: { status: 'DRAFT' },
      $inc: { version: 1 },
      $push: {
        reopenHistory: { by: actorId, at: now, reason },
        auditLog: { action: 'REOPENED', by: actorId, at: now, note: reason },
      },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Payroll run could not be reopened', 409, ERROR_CODES.PAYROLL_LOCKED);
  await Payslip.updateMany({ runId: updated._id }, { $set: { isPublished: false } });
  return updated;
}

async function listPayslipsByRun(runId) {
  return Payslip.find({ runId })
    .populate('employeeId', 'employeeCode')
    .sort({ 'snapshot.employeeCode': 1 })
    .lean();
}

async function addAdjustment({ payslipId, body, actorId }) {
  const slip = await Payslip.findById(payslipId);
  if (!slip) throw new AppError('Payslip not found', 404, ERROR_CODES.NOT_FOUND);
  const run = await PayrollRun.findById(slip.runId).lean();
  if (!run || run.status === 'FINALIZED') {
    throw new AppError('Cannot adjust a finalized payslip', 409, ERROR_CODES.PAYROLL_LOCKED);
  }

  slip.adjustments.push({ ...body, by: actorId, at: new Date() });
  const calc = calculatePayslip({
    structure: slip.snapshot?.structure || { components: [] },
    policy: run.policySnapshot,
    days: slip.days,
    time: slip.time,
    adjustments: slip.adjustments,
  });
  slip.lines = calc.lines;
  slip.grossPaise = calc.grossPaise;
  slip.deductionPaise = calc.deductionPaise;
  slip.netPaise = calc.netPaise;
  await slip.save();
  return slip;
}

async function updatePaymentStatus({ payslipId, body }) {
  const slip = await Payslip.findByIdAndUpdate(
    payslipId,
    {
      $set: {
        paymentStatus: body.paymentStatus,
        paidOn: body.paidOn ? new Date(body.paidOn) : body.paymentStatus === 'PAID' ? new Date() : null,
        paymentReference: body.paymentReference || '',
      },
    },
    { new: true }
  );
  if (!slip) throw new AppError('Payslip not found', 404, ERROR_CODES.NOT_FOUND);
  return slip;
}

async function exportRunCsv(runId) {
  const run = await PayrollRun.findById(runId).lean();
  if (!run) throw new AppError('Payroll run not found', 404, ERROR_CODES.NOT_FOUND);
  const slips = await Payslip.find({ runId }).sort({ 'snapshot.employeeCode': 1 }).lean();

  const columns = [
    'month',
    'employeeCode',
    'employeeName',
    'calendarDays',
    'payableDays',
    'absentDays',
    'grossPaise',
    'deductionPaise',
    'netPaise',
    'paymentStatus',
  ];
  const rows = slips.map((s) => ({
    month: s.month,
    employeeCode: s.snapshot?.employeeCode || '',
    employeeName: s.snapshot?.employeeName || '',
    calendarDays: s.days?.calendar ?? 0,
    payableDays: s.days?.payable ?? 0,
    absentDays: s.days?.absent ?? 0,
    grossPaise: s.grossPaise,
    deductionPaise: s.deductionPaise,
    netPaise: s.netPaise,
    paymentStatus: s.paymentStatus,
  }));
  return toCsvBuffer(columns, rows);
}

async function listMyPublishedPayslips(userId) {
  return Payslip.find({ userId, isPublished: true }).sort({ month: -1 }).lean();
}

async function getPayslipForDownload({ payslipId, userId, isAdmin = false }) {
  const slip = await Payslip.findById(payslipId).lean();
  if (!slip) throw new AppError('Payslip not found', 404, ERROR_CODES.NOT_FOUND);
  if (!isAdmin) {
    if (String(slip.userId) !== String(userId) || !slip.isPublished) {
      throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
    }
  }
  return slip;
}

module.exports = {
  listPolicies,
  createPolicy,
  listSalaryStructures,
  createSalaryStructure,
  getEmployeeAttendanceSummary,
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
  exportRunCsv,
  listMyPublishedPayslips,
  getPayslipForDownload,
};
