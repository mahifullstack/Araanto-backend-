const { ERROR_CODES } = require('../config/constants');
const AppError = require('./AppError');

const IST_OFFSET_MS = 5.5 * 60 * 60 * 1000;
const DAY_MS = 24 * 60 * 60 * 1000;

/**
 * Returns true if quantity has at most 3 decimal places.
 */
function hasValidQuantityPrecision(quantity) {
  const scaled = quantity * 1000;
  return Math.abs(scaled - Math.round(scaled)) < 1e-6;
}

/**
 * Computes line gross, line total, and aggregate sale totals strictly in integer paise.
 */
function calculateSaleTotals(items) {
  let subTotalPaise = 0;
  let discountTotalPaise = 0;

  const computedItems = items.map((item, idx) => {
    if (!hasValidQuantityPrecision(item.quantity)) {
      throw new AppError(
        `Item #${idx + 1}: quantity allows at most 3 decimal places`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    const ratePaise = Math.round(item.ratePaise);
    const discountPaise = Math.round(item.discountPaise || 0);
    const grossPaise = Math.round(item.quantity * ratePaise);

    if (discountPaise > grossPaise) {
      throw new AppError(
        `Item #${idx + 1}: discountPaise cannot exceed line amount`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }

    const lineTotalPaise = grossPaise - discountPaise;
    subTotalPaise += grossPaise;
    discountTotalPaise += discountPaise;

    return {
      ...item,
      ratePaise,
      discountPaise,
      lineTotalPaise,
    };
  });

  const totalPaise = subTotalPaise - discountTotalPaise;

  return {
    items: computedItems,
    subTotalPaise,
    discountTotalPaise,
    totalPaise,
  };
}

/**
 * Returns UTC Date boundaries corresponding to the IST (UTC+05:30) day containing `date`.
 */
function getIstDayBounds(date = new Date()) {
  const istTime = date.getTime() + IST_OFFSET_MS;
  const istDayStart = Math.floor(istTime / DAY_MS) * DAY_MS;
  const startOfDay = new Date(istDayStart - IST_OFFSET_MS);
  const endOfDay = new Date(startOfDay.getTime() + DAY_MS - 1);
  return { startOfDay, endOfDay };
}

/**
 * Returns true if the provided date falls after the end of today in IST.
 */
function isFutureIstDate(date) {
  const { endOfDay } = getIstDayBounds(new Date());
  return date.getTime() > endOfDay.getTime();
}

module.exports = {
  calculateSaleTotals,
  getIstDayBounds,
  isFutureIstDate,
  hasValidQuantityPrecision,
};
