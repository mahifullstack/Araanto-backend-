const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../../server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { Employee } = require('../../models/Employee');
const { Department } = require('../../models/Department');
const { Designation } = require('../../models/Designation');
const { Shift } = require('../../models/Shift');
const { Holiday } = require('../../models/Holiday');
const { LeaveRecord } = require('../../models/LeaveRecord');
const { AttendanceSession } = require('../../models/AttendanceSession');
const { PayrollPolicy } = require('../../models/PayrollPolicy');
const { SalaryStructure } = require('../../models/SalaryStructure');
const { PayrollRun } = require('../../models/PayrollRun');
const { Payslip } = require('../../models/Payslip');
const { signAccessToken } = require('../../services/token.service');
const { calculatePayslip } = require('../../services/payrollCalculator.service');
const { getMonthDates } = require('../../services/calendar.service');

let mongoServer;
let superAdmin;
let empUser1;
let empUser2;
let superAdminToken;
let emp1Token;
let emp2Token;

async function makeToken(user) {
  const familyId = `pay-fam-${user._id.toString()}`;
  await Session.create({
    userId: user._id,
    familyId,
    tokenHash: `hash-${familyId}`,
    clientType: 'mobile',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return signAccessToken(user, familyId);
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    Employee.init(),
    Department.init(),
    Designation.init(),
    Shift.init(),
    Holiday.init(),
    LeaveRecord.init(),
    PayrollPolicy.init(),
    SalaryStructure.init(),
    PayrollRun.init(),
    Payslip.init(),
  ]);

  superAdmin = await User.create({
    name: 'Pay SuperAdmin',
    loginMethod: 'PASSWORD',
    loginId: 'pay_super',
    mobile: '9600000001',
    email: 'pay_super@araanto.test',
    role: ROLES.SUPER_ADMIN,
    permissions: Object.values(PERMISSIONS),
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  empUser1 = await User.create({
    name: 'Pay Emp One',
    loginMethod: 'PASSWORD',
    loginId: 'pay_emp1',
    mobile: '9600000002',
    email: 'pay_emp1@araanto.test',
    role: ROLES.ENGINEER,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  empUser2 = await User.create({
    name: 'Pay Emp Two',
    loginMethod: 'PASSWORD',
    loginId: 'pay_emp2',
    mobile: '9600000003',
    email: 'pay_emp2@araanto.test',
    role: ROLES.SALES,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  superAdminToken = await makeToken(superAdmin);
  emp1Token = await makeToken(empUser1);
  emp2Token = await makeToken(empUser2);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.24 — Payroll Calculator Unit Tests', () => {
  const structure = {
    components: [{ code: 'BASIC', label: 'Basic Salary', type: 'EARNING', amountPaise: 3000000, prorate: true }],
  };

  test('CALENDAR_DAYS: 28/30 days = Rs 28,000', () => {
    const res = calculatePayslip({
      structure,
      policy: { prorationBasis: 'CALENDAR_DAYS', roundingPaise: 100 },
      days: { calendar: 30, working: 26, payable: 28 },
      time: { workedMinutes: 0, lateCount: 0, overtimeMinutes: 0 },
    });
    expect(res.grossPaise).toBe(2800000);
    expect(res.netPaise).toBe(2800000);
  });

  test('WORKING_DAYS: 20/25 days = Rs 24,000', () => {
    const res = calculatePayslip({
      structure,
      policy: { prorationBasis: 'WORKING_DAYS', roundingPaise: 100 },
      days: { calendar: 30, working: 25, payable: 20 },
      time: { workedMinutes: 0, lateCount: 0, overtimeMinutes: 0 },
    });
    expect(res.grossPaise).toBe(2400000);
  });

  test('FIXED_30: capped at 30 even if 31 payable days', () => {
    const res = calculatePayslip({
      structure,
      policy: { prorationBasis: 'FIXED_30', roundingPaise: 100 },
      days: { calendar: 31, working: 27, payable: 31 },
      time: { workedMinutes: 0, lateCount: 0, overtimeMinutes: 0 },
    });
    expect(res.grossPaise).toBe(3000000);
  });
});

describe('Module 4.24 — HRM & Payroll Section 15 E2E', () => {
  const month = '2026-11'; // 30-day month
  let shiftId;
  let emp1Id;
  let runId;
  let emp1PayslipId;

  test('Complete payroll workflow from policy to finalize, PDF, CSV, and self-access', async () => {
    // 1. Policy missing blocks run creation
    const noPol = await request(app)
      .post('/api/v1/payroll/runs')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ month });
    expect(noPol.status).toBe(409);
    expect(noPol.body.error.code).toBe('PAYROLL_POLICY_MISSING');

    // Create CALENDAR_DAYS policy
    const pol = await request(app)
      .post('/api/v1/payroll/policies')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        effectiveFrom: '2026-01',
        prorationBasis: 'CALENDAR_DAYS',
        paidWeeklyOff: true,
        paidHoliday: true,
        roundingPaise: 100,
      });
    expect(pol.status).toBe(201);

    // Create shift (Sun weekly off, 8h full day, 4h half day)
    const shift = await request(app)
      .post('/api/v1/shifts')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        name: 'General Shift',
        startTime: '09:00',
        endTime: '18:00',
        fullDayMinutes: 480,
        halfDayMinutes: 240,
        weeklyOffs: [0],
      });
    expect(shift.status).toBe(201);
    shiftId = shift.body.data.item._id;

    // Create employee 1
    const emp1 = await request(app)
      .post('/api/v1/employees')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        userId: empUser1._id,
        joiningDate: '2026-01-01',
        shiftId,
      });
    expect(emp1.status).toBe(201);
    expect(emp1.body.data.employee.employeeCode).toMatch(/^EMP-/);
    emp1Id = emp1.body.data.employee._id;

    // Circular/self reporting manager blocked
    const selfMgr = await request(app)
      .patch(`/api/v1/employees/${emp1Id}`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reportingManagerId: emp1Id });
    expect(selfMgr.status).toBe(422);

    // Salary structure Rs 30,000 (3000000 paise)
    const sal = await request(app)
      .post(`/api/v1/employees/${emp1Id}/salary-structures`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({
        effectiveFrom: '2026-01-01',
        components: [
          { code: 'BASIC', label: 'Basic Salary', type: 'EARNING', amountPaise: 3000000, prorate: true },
        ],
      });
    expect(sal.status).toBe(201);

    // 2. Give approved attendance for all non-Sunday days EXCEPT 2 unpaid absent days
    const { dates } = getMonthDates(month);
    const workingDates = dates.filter((d) => new Date(`${d}T00:00:00.000Z`).getUTCDay() !== 0);
    const presentDates = workingDates.slice(0, workingDates.length - 2);
    for (const d of presentDates) {
      await AttendanceSession.create({
        userId: empUser1._id,
        roleSnapshot: ROLES.ENGINEER,
        workDate: d,
        state: 'CLOSED',
        clockInAt: new Date(`${d}T03:30:00.000Z`), // 09:00 IST
        clockOutAt: new Date(`${d}T12:30:00.000Z`), // 18:00 IST
        workedMinutes: 480,
        clockInApproval: { status: 'NOT_REQUIRED' },
        clockOutApproval: { status: 'NOT_REQUIRED' },
      });
    }

    // 3. Create & calculate payroll run -> gross = Rs 28,000
    const runRes = await request(app)
      .post('/api/v1/payroll/runs')
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ month });
    expect(runRes.status).toBe(201);
    runId = runRes.body.data.run._id;

    const calcRes = await request(app)
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(calcRes.status).toBe(200);

    const slipsRes = await request(app)
      .get(`/api/v1/payroll/runs/${runId}/payslips`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(slipsRes.status).toBe(200);
    expect(slipsRes.body.data.items.length).toBe(1);
    const slip = slipsRes.body.data.items[0];
    emp1PayslipId = slip._id;
    expect(slip.days.absent).toBe(2);
    expect(slip.days.payable).toBe(28);
    expect(slip.grossPaise).toBe(2800000);
    expect(slip.netPaise).toBe(2800000);

    // 4. Add incentive (+100000) and deduction (-50000)
    await request(app)
      .post(`/api/v1/payslips/${emp1PayslipId}/adjustments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ type: 'ADDITION', label: 'Incentive', amountPaise: 100000, reason: 'Performance bonus' });

    const adj2 = await request(app)
      .post(`/api/v1/payslips/${emp1PayslipId}/adjustments`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ type: 'DEDUCTION', label: 'Advance', amountPaise: 50000, reason: 'Salary advance recovery' });
    expect(adj2.status).toBe(200);
    expect(adj2.body.data.payslip.grossPaise).toBe(2900000);
    expect(adj2.body.data.payslip.deductionPaise).toBe(50000);
    expect(adj2.body.data.payslip.netPaise).toBe(2850000);

    // 5. Submit review & finalize
    const revRes = await request(app)
      .post(`/api/v1/payroll/runs/${runId}/submit-review`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(revRes.status).toBe(200);

    const finRes = await request(app)
      .post(`/api/v1/payroll/runs/${runId}/finalize`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(finRes.status).toBe(200);
    expect(finRes.body.data.run.status).toBe('FINALIZED');

    // Finalized run cannot be recalculated
    const recalcLocked = await request(app)
      .post(`/api/v1/payroll/runs/${runId}/calculate`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(recalcLocked.status).toBe(409);
    expect(recalcLocked.body.error.code).toBe('PAYROLL_LOCKED');

    // 6. PDF & CSV downloads work
    const pdfRes = await request(app)
      .get(`/api/v1/me/payslips/${emp1PayslipId}/pdf`)
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(pdfRes.status).toBe(200);
    expect(pdfRes.headers['content-type']).toContain('application/pdf');

    const csvRes = await request(app)
      .get(`/api/v1/payroll/runs/${runId}/export`)
      .set('Authorization', `Bearer ${superAdminToken}`);
    expect(csvRes.status).toBe(200);
    expect(csvRes.headers['content-type']).toContain('text/csv');

    // Employee sees only their own payslip; emp2 gets 403
    const mySlips = await request(app)
      .get('/api/v1/me/payslips')
      .set('Authorization', `Bearer ${emp1Token}`);
    expect(mySlips.status).toBe(200);
    expect(mySlips.body.data.items.length).toBe(1);

    const otherPdf = await request(app)
      .get(`/api/v1/me/payslips/${emp1PayslipId}/pdf`)
      .set('Authorization', `Bearer ${emp2Token}`);
    expect(otherPdf.status).toBe(403);

    // SUPER_ADMIN can reopen when no payslip is PAID
    const reopen = await request(app)
      .post(`/api/v1/payroll/runs/${runId}/reopen`)
      .set('Authorization', `Bearer ${superAdminToken}`)
      .send({ reason: 'Correction requested by management' });
    expect(reopen.status).toBe(200);
    expect(reopen.body.data.run.status).toBe('DRAFT');
  });
});
