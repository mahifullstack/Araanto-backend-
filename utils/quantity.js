const WHOLE_UNITS = new Set(['NOS', 'PCS', 'SET']);

function round3(n) {
  return Math.round(Number(n || 0) * 1000) / 1000;
}

function isWholeUnit(unit) {
  return WHOLE_UNITS.has(String(unit || '').toUpperCase());
}

function hasMax3Decimals(n) {
  if (typeof n !== 'number' || Number.isNaN(n)) return false;
  return Math.abs(Math.round(n * 1000) - n * 1000) < 1e-9;
}

module.exports = {
  WHOLE_UNITS,
  round3,
  isWholeUnit,
  hasMax3Decimals,
};
