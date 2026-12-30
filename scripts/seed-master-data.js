/**
 * Idempotent seed script for system MasterValue records already defined in code.
 * Supports --dry-run flag.
 */
const mongoose = require('mongoose');
const { env } = require('../config/env');
const { MasterValue, normalizeMasterName } = require('../models/MasterValue');

const SYSTEM_SEEDS = [
  // Units (from Challan / Inventory)
  { type: 'UNIT', code: 'NOS', name: 'Numbers', isSystem: true, sortOrder: 1 },
  { type: 'UNIT', code: 'PCS', name: 'Pieces', isSystem: true, sortOrder: 2 },
  { type: 'UNIT', code: 'SET', name: 'Set', isSystem: true, sortOrder: 3 },
  { type: 'UNIT', code: 'METER', name: 'Meter', isSystem: true, sortOrder: 4 },
  { type: 'UNIT', code: 'KG', name: 'Kilogram', isSystem: true, sortOrder: 5 },
  { type: 'UNIT', code: 'OTHER', name: 'Other', isSystem: true, sortOrder: 6 },
  // Payment modes (from 4.22 / 4.30)
  { type: 'PAYMENT_MODE', code: 'CASH', name: 'Cash', isSystem: true, sortOrder: 1 },
  { type: 'PAYMENT_MODE', code: 'BANK_TRANSFER', name: 'Bank Transfer', isSystem: true, sortOrder: 2 },
  { type: 'PAYMENT_MODE', code: 'UPI', name: 'UPI', isSystem: true, sortOrder: 3 },
  { type: 'PAYMENT_MODE', code: 'CHEQUE', name: 'Cheque', isSystem: true, sortOrder: 4 },
  { type: 'PAYMENT_MODE', code: 'RAZORPAY', name: 'Razorpay Online', isSystem: true, sortOrder: 5 },
  // Challan types (from 4.7)
  { type: 'CHALLAN_TYPE', code: 'SALE_DELIVERY', name: 'Sale Delivery', isSystem: true, sortOrder: 1 },
  { type: 'CHALLAN_TYPE', code: 'INSTALLATION', name: 'Installation', isSystem: true, sortOrder: 2 },
  { type: 'CHALLAN_TYPE', code: 'SERVICE', name: 'Service', isSystem: true, sortOrder: 3 },
  { type: 'CHALLAN_TYPE', code: 'RETURNABLE', name: 'Returnable', isSystem: true, sortOrder: 4 },
  // Ticket status labels (from 4.4 / 4.6 / 4.18)
  { type: 'TICKET_STATUS_LABEL', code: 'NEW', name: 'New', isSystem: true, sortOrder: 1, meta: { color: '#3B82F6' } },
  { type: 'TICKET_STATUS_LABEL', code: 'UNDER_REVIEW', name: 'Under Review', isSystem: true, sortOrder: 2, meta: { color: '#F59E0B' } },
  { type: 'TICKET_STATUS_LABEL', code: 'ASSIGNED', name: 'Assigned', isSystem: true, sortOrder: 3, meta: { color: '#6366F1' } },
  { type: 'TICKET_STATUS_LABEL', code: 'IN_PROGRESS', name: 'In Progress', isSystem: true, sortOrder: 4, meta: { color: '#8B5CF6' } },
  { type: 'TICKET_STATUS_LABEL', code: 'COMPLETED', name: 'Completed', isSystem: true, sortOrder: 5, meta: { color: '#10B981' } },
  { type: 'TICKET_STATUS_LABEL', code: 'CLOSED', name: 'Closed', isSystem: true, sortOrder: 6, meta: { color: '#6B7280' } },
  { type: 'TICKET_STATUS_LABEL', code: 'CANCELLED', name: 'Cancelled', isSystem: true, sortOrder: 7, meta: { color: '#EF4444' } },
];

async function run() {
  const dryRun = process.argv.includes('--dry-run');
  await mongoose.connect(env.MONGO_URI);
  let created = 0;
  let skipped = 0;

  for (const s of SYSTEM_SEEDS) {
    const existing = await MasterValue.findOne({ type: s.type, code: s.code }).lean();
    if (existing) {
      skipped += 1;
      continue;
    }
    if (!dryRun) {
      await MasterValue.create({ ...s, normalizedName: normalizeMasterName(s.name), isActive: true });
    }
    created += 1;
  }

  console.log(`[seed-master-data] dryRun=${dryRun} created=${created} skipped=${skipped}`);
  await mongoose.disconnect();
}

if (require.main === module) {
  run().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}

module.exports = { SYSTEM_SEEDS };
