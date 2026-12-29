const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');

/**
 * Single source of truth for ALL invoice integer-paise math.
 * taxable = round(quantity * ratePaise) - discountPaise
 * tax     = round(taxable * taxRatePercent / 100)
 * total   = taxable + tax + roundOffPaise
 */
function calculateInvoiceTotals({ items = [], roundOffPaise = 0, taxBreakup = null }) {
  if (roundOffPaise < -100 || roundOffPaise > 100 || !Number.isInteger(roundOffPaise)) {
    throw new AppError('roundOffPaise must be an integer between -100 and 100', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  let totalTaxable = 0;
  let totalDiscount = 0;
  let totalTax = 0;

  const calculatedItems = items.map((item) => {
    const gross = Math.round(item.quantity * item.ratePaise);
    const discount = item.discountPaise || 0;
    if (discount > gross) {
      throw new AppError(`Discount exceeds line amount for "${item.description}"`, 422, ERROR_CODES.VALIDATION_ERROR);
    }
    const taxablePaise = gross - discount;
    const taxRatePercent = item.taxRatePercent || 0;
    const taxPaise = Math.round((taxablePaise * taxRatePercent) / 100);
    const lineTotalPaise = taxablePaise + taxPaise;

    totalTaxable += taxablePaise;
    totalDiscount += discount;
    totalTax += taxPaise;

    return {
      description: item.description,
      productId: item.productId || null,
      quantity: item.quantity,
      unit: item.unit || 'NOS',
      ratePaise: item.ratePaise,
      discountPaise: discount,
      taxRatePercent,
      taxablePaise,
      taxPaise,
      lineTotalPaise,
    };
  });

  if (taxBreakup) {
    const sum = (taxBreakup.cgstPaise || 0) + (taxBreakup.sgstPaise || 0) + (taxBreakup.igstPaise || 0);
    if (sum > 0 && sum !== totalTax) {
      throw new AppError(
        `taxBreakup sum (${sum}) must equal taxPaise (${totalTax})`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
  }

  const totalPaise = totalTaxable + totalTax + roundOffPaise;
  if (totalPaise < 0) {
    throw new AppError('Invoice total cannot be negative', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  return {
    items: calculatedItems,
    taxablePaise: totalTaxable,
    discountPaise: totalDiscount,
    taxPaise: totalTax,
    roundOffPaise,
    totalPaise,
  };
}

module.exports = { calculateInvoiceTotals };
