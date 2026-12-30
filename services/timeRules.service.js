const { getIstMinutesOfDay } = require('../utils/dates');
const { getMonthDates, getDayOfWeekUtc } = require('./calendar.service');

function parseHhMm(str) {
  if (!str) return null;
  const [h, m] = String(str).split(':').map(Number);
  return h * 60 + m;
}

/**
 * Classifies each day of a month in strict order:
 *   1. before joining / after exit
 *   2. approved attendance
 *   3. leave record
 *   4. paid holiday
 *   5. weekly off
 *   6. absent
 *
 * Pure function — deterministic, no DB calls.
 */
function classifyMonth({
  month,
  employee,
  shift,
  policy,
  attendanceSessions = [],
  holidays = [],
  leaveRecords = [],
}) {
  const { dates, daysInMonth } = getMonthDates(month);
  const weeklyOffs = new Set(shift?.weeklyOffs ?? [0]);
  const holidayMap = new Map(holidays.map((h) => [h.date, h]));
  const leaveMap = new Map(leaveRecords.filter((l) => !l.isVoid).map((l) => [l.date, l]));

  // Aggregate approved attendance per IST workDate
  const attByDate = new Map();
  for (const s of attendanceSessions) {
    const prev = attByDate.get(s.workDate) || { minutes: 0, sessions: [] };
    prev.minutes += s.workedMinutes || 0;
    prev.sessions.push(s);
    attByDate.set(s.workDate, prev);
  }

  const fullDayMin = shift?.fullDayMinutes ?? 480;
  const halfDayMin = shift?.halfDayMinutes ?? 240;
  const shiftStartMin = parseHhMm(shift?.startTime);
  const shiftEndMin = parseHhMm(shift?.endTime);
  const graceMin = shift?.graceMinutes ?? 0;
  const paidWeeklyOff = policy?.paidWeeklyOff ?? true;
  const paidHoliday = policy?.paidHoliday ?? true;
  const calcTimeFlags = Boolean(shift && policy);

  const days = {
    calendar: daysInMonth,
    working: 0,
    present: 0,
    halfDay: 0,
    paidLeave: 0,
    unpaidLeave: 0,
    holiday: 0,
    weeklyOff: 0,
    absent: 0,
    payable: 0,
  };

  let workedMinutes = 0;
  let lateCount = calcTimeFlags ? 0 : null;
  let earlyCount = calcTimeFlags ? 0 : null;
  let shortMinutes = calcTimeFlags ? 0 : null;
  let overtimeMinutes = calcTimeFlags ? 0 : null;
  const dailyBreakdown = [];

  for (const date of dates) {
    const dow = getDayOfWeekUtc(date);
    const isWeeklyOff = weeklyOffs.has(dow);
    const holiday = holidayMap.get(date) || null;
    const isPaidHoliday = Boolean(holiday && holiday.isPaid && paidHoliday);

    if (!isWeeklyOff && !isPaidHoliday) {
      days.working += 1;
    }

    // 1. Before joining / after exit
    if (
      (employee.joiningDate && date < employee.joiningDate) ||
      (employee.exitDate && date > employee.exitDate)
    ) {
      dailyBreakdown.push({ date, status: 'OUT_OF_EMPLOYMENT', payable: 0 });
      continue;
    }

    const att = attByDate.get(date);
    const leave = leaveMap.get(date);
    let dayPayable = 0;
    let status = 'ABSENT';

    // 2. Approved attendance
    if (att && att.minutes > 0) {
      workedMinutes += att.minutes;

      if (calcTimeFlags && att.sessions.length > 0) {
        const firstIn = getIstMinutesOfDay(new Date(att.sessions[0].clockInAt));
        if (shiftStartMin !== null && firstIn > shiftStartMin + graceMin) {
          lateCount += 1;
        }
        const lastSession = att.sessions[att.sessions.length - 1];
        if (lastSession.clockOutAt && shiftEndMin !== null) {
          const lastOut = getIstMinutesOfDay(new Date(lastSession.clockOutAt));
          if (lastOut < shiftEndMin) earlyCount += 1;
        }
        if (att.minutes < fullDayMin) {
          shortMinutes += fullDayMin - att.minutes;
        } else if (att.minutes > fullDayMin) {
          overtimeMinutes += att.minutes - fullDayMin;
        }
      }

      if (att.minutes >= fullDayMin) {
        days.present += 1;
        dayPayable = 1;
        status = 'PRESENT';
      } else if (att.minutes >= halfDayMin) {
        days.halfDay += 1;
        dayPayable = 0.5;
        status = 'HALF_DAY';
        if (leave && leave.portion === 0.5) {
          if (leave.isPaid) {
            days.paidLeave += 0.5;
            dayPayable += 0.5;
          } else {
            days.unpaidLeave += 0.5;
          }
        }
      } else if (leave) {
        // Less than half day worked — apply leave if present
        if (leave.isPaid) {
          days.paidLeave += leave.portion;
          dayPayable = leave.portion;
        } else {
          days.unpaidLeave += leave.portion;
        }
        status = leave.isPaid ? 'PAID_LEAVE' : 'UNPAID_LEAVE';
      } else {
        days.absent += 1;
        status = 'ABSENT';
      }
    } else if (leave) {
      // 3. Leave record
      if (leave.isPaid) {
        days.paidLeave += leave.portion;
        dayPayable = leave.portion;
        status = 'PAID_LEAVE';
      } else {
        days.unpaidLeave += leave.portion;
        status = 'UNPAID_LEAVE';
      }
    } else if (isPaidHoliday) {
      // 4. Paid holiday (holiday on weekly off counted once as holiday)
      days.holiday += 1;
      dayPayable = policy?.prorationBasis === 'WORKING_DAYS' ? 0 : 1;
      status = 'HOLIDAY';
    } else if (isWeeklyOff) {
      // 5. Weekly off
      days.weeklyOff += 1;
      dayPayable =
        policy?.prorationBasis === 'WORKING_DAYS' ? 0 : paidWeeklyOff ? 1 : 0;
      status = 'WEEKLY_OFF';
    } else {
      // 6. Absent
      days.absent += 1;
      dayPayable = 0;
      status = 'ABSENT';
    }

    // Hard cap: a date can never count more than 1 payable day
    dayPayable = Math.min(1, dayPayable);
    days.payable += dayPayable;
    dailyBreakdown.push({ date, status, payable: dayPayable, workedMinutes: att?.minutes || 0 });
  }

  if (policy?.prorationBasis === 'FIXED_30') {
    days.payable = Math.min(30, days.payable);
  }

  return {
    days,
    time: {
      workedMinutes,
      lateCount,
      earlyCount,
      shortMinutes,
      overtimeMinutes,
    },
    dailyBreakdown,
  };
}

module.exports = { classifyMonth };
