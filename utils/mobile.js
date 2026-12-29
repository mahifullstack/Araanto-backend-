const INDIAN_MOBILE_REGEX = /^(?:\+91)?([6-9]\d{9})$/;

/**
 * Normalizes an Indian mobile number (10 digits or +91XXXXXXXXXX) to +91XXXXXXXXXX.
 * Returns null if invalid.
 *
 * @param {string} value
 * @returns {string|null}
 */
function normalizeMobile(value) {
  if (typeof value !== 'string') {
    return null;
  }

  const trimmed = value.trim();
  const match = INDIAN_MOBILE_REGEX.exec(trimmed);
  if (!match) {
    return null;
  }

  return `+91${match[1]}`;
}

/**
 * Checks whether a value is a valid Indian mobile number.
 *
 * @param {string} value
 * @returns {boolean}
 */
function isValidIndianMobile(value) {
  return normalizeMobile(value) !== null;
}

module.exports = {
  normalizeMobile,
  isValidIndianMobile,
};
