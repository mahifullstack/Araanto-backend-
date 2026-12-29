const { IST_OFFSET_MS } = require('./dates');

/**
 * Returns Indian financial year string (1 April - 31 March, IST) for a given date.
 * Examples:
 *   2026-03-31 (IST) -> '2025-26'
 *   2026-04-01 (IST) -> '2026-27'
 */
function getFinancialYear(date = new Date()) {
  const dt = date instanceof Date ? date : new Date(date);
  const ist = new Date(dt.getTime() + IST_OFFSET_MS);
  const year = ist.getUTCFullYear();
  const month = ist.getUTCMonth() + 1; // 1..12

  const startYear = month >= 4 ? year : year - 1;
  const endYearShort = String((startYear + 1) % 100).padStart(2, '0');
  return `${startYear}-${endYearShort}`;
}

module.exports = {
  getFinancialYear,
};
