const Counter = require('../models/Counter');

/**
 * Atomically increments and returns the next sequence number for a given key.
 *
 * @param {string} key
 * @returns {Promise<number>}
 */
async function getNextSequence(key) {
  const doc = await Counter.findOneAndUpdate(
    { key },
    { $inc: { lastNumber: 1 } },
    {
      new: true,
      upsert: true,
      setDefaultsOnInsert: true,
    }
  );
  return doc.lastNumber;
}

/**
 * Generates an atomic sequential customer ID in the format CUS-000001.
 *
 * @returns {Promise<string>}
 */
async function generateCustomerId() {
  const seq = await getNextSequence('customer');
  return `CUS-${String(seq).padStart(6, '0')}`;
}

/**
 * Generates an atomic sequential enquiry number in the format ENQ-000001.
 *
 * @returns {Promise<string>}
 */
async function generateEnquiryNo() {
  const seq = await getNextSequence('enquiry');
  return `ENQ-${String(seq).padStart(6, '0')}`;
}

/**
 * Generates an atomic sequential sale number in the format SAL-000001.
 *
 * @returns {Promise<string>}
 */
async function generateSaleNo() {
  const seq = await getNextSequence('sale');
  return `SAL-${String(seq).padStart(6, '0')}`;
}

/**
 * Generates an atomic sequential complaint number in the format CMP-000001.
 *
 * @returns {Promise<string>}
 */
async function generateComplaintNo() {
  const seq = await getNextSequence('complaint');
  return `CMP-${String(seq).padStart(6, '0')}`;
}

/**
 * Generates an atomic sequential asset number in the format AST-000001.
 *
 * @returns {Promise<string>}
 */
async function generateAssetNo() {
  const seq = await getNextSequence('asset');
  return `AST-${String(seq).padStart(6, '0')}`;
}

module.exports = {
  getNextSequence,
  generateCustomerId,
  generateEnquiryNo,
  generateSaleNo,
  generateComplaintNo,
  generateAssetNo,
};
