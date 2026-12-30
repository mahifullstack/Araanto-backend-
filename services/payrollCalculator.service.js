/**
 * Pure payroll calculation functions.
 * All money is integer paise. Same inputs always produce identical output.
 */

function getBasisDays(prorationBasis, days) {
  if (prorationBasis === 'WORKING_DAYS') return days.working || 1;
  if (prorationBasis === 'FIXED_30') return 30;
  return days.calendar || 30;
}

function roundToNearestPaise(value, roundingPaise = 100) {
  if (!roundingPaise || roundingPaise <= 1) return Math.round(value);
  return Math.round(value / roundingPaise) * roundingPaise;
}

/**
 * Calculates payslip lines and totals for an employee given a single salary structure,
 * classified days/time, policy, and existing manual adjustments.
 */
function calculatePayslip({ structure, policy, days, time, adjustments = [] }) {
  const basisDays = getBasisDays(policy.prorationBasis, days);
  const payableDays =
    policy.prorationBasis === 'FIXED_30' ? Math.min(30, days.payable) : days.payable;

  const lines = [];
  let earningsTotal = 0;
  let deductionsTotal = 0;

  for (const comp of structure?.components || []) {
    const calculated = comp.prorate
      ? Math.round((comp.amountPaise * payableDays) / basisDays)
      : comp.amountPaise;

    lines.push({
      code: comp.code,
      label: comp.label,
      type: comp.type,
      baseAmountPaise: comp.amountPaise,
      calculatedPaise: calculated,
      prorated: Boolean(comp.prorate),
    });

    if (comp.type === 'EARNING') earningsTotal += calculated;
    else deductionsTotal += calculated;
  }

  // Optional overtime earning (only if policy enables it)
  if (
    policy.overtimeEnabled &&
    policy.overtimeRatePaisePerHour > 0 &&
    time?.overtimeMinutes > 0
  ) {
    const otPaise = Math.round((time.overtimeMinutes / 60) * policy.overtimeRatePaisePerHour);
    if (otPaise > 0) {
      lines.push({
        code: 'OVERTIME',
        label: 'Overtime',
        type: 'EARNING',
        baseAmountPaise: policy.overtimeRatePaisePerHour,
        calculatedPaise: otPaise,
        prorated: false,
      });
      earningsTotal += otPaise;
    }
  }

  // Optional late deduction (only if policy enables it)
  if (
    policy.lateRuleEnabled &&
    policy.lateCountPerHalfDay > 0 &&
    time?.lateCount >= policy.lateCountPerHalfDay
  ) {
    const halfDays = Math.floor(time.lateCount / policy.lateCountPerHalfDay);
    const proratableEarnings = (structure?.components || [])
      .filter((c) => c.type === 'EARNING' && c.prorate)
      .reduce((sum, c) => sum + c.amountPaise, 0);
    const perHalfDayPaise = Math.round((proratableEarnings * 0.5) / basisDays);
    const lateDedPaise = halfDays * perHalfDayPaise;
    if (lateDedPaise > 0) {
      lines.push({
        code: 'LATE_DED',
        label: `Late Deduction (${halfDays} half-day)`,
        type: 'DEDUCTION',
        baseAmountPaise: perHalfDayPaise,
        calculatedPaise: lateDedPaise,
        prorated: false,
      });
      deductionsTotal += lateDedPaise;
    }
  }

  let additions = 0;
  let adjDeductions = 0;
  for (const adj of adjustments || []) {
    if (adj.type === 'ADDITION') additions += adj.amountPaise;
    else adjDeductions += adj.amountPaise;
  }

  const grossPaise = earningsTotal + additions;
  const deductionPaise = deductionsTotal + adjDeductions;
  const rawNet = grossPaise - deductionPaise;
  const netPaise = roundToNearestPaise(rawNet, policy.roundingPaise);

  return {
    lines,
    grossPaise,
    deductionPaise,
    netPaise,
    isNegativeNet: netPaise < 0,
  };
}

module.exports = {
  getBasisDays,
  roundToNearestPaise,
  calculatePayslip,
};
