const mongoose = require('mongoose');
require('../config/env');
const connectDB = require('../config/db');
const { logger } = require('../config/logger');
const { Complaint } = require('../models/Complaint');
const { LOCATION_SOURCES } = require('../models/CustomerLocation');
const locationService = require('../services/location.service');

/**
 * Idempotently creates saved CustomerLocation records from existing Complaint locations.
 * Skips duplicates and never modifies existing Complaint documents.
 */
async function backfillLocations() {
  const complaints = await Complaint.find({})
    .select('customerId location createdAt')
    .sort({ createdAt: 1 })
    .lean();

  let created = 0;
  let skipped = 0;

  for (const c of complaints) {
    const loc = c.location;
    if (!loc) {
      skipped += 1;
      continue;
    }

    const hasCoords = loc.latitude !== null && loc.latitude !== undefined && loc.longitude !== null && loc.longitude !== undefined;
    const hasAddress = Boolean(loc.addressText && loc.addressText.trim().length > 0);
    if (!hasCoords && !hasAddress) {
      skipped += 1;
      continue;
    }

    // eslint-disable-next-line no-await-in-loop
    const result = await locationService.createSavedLocation({
      customerId: c.customerId,
      actorId: c.customerId,
      payload: {
        addressText: loc.addressText || '',
        landmark: loc.landmark || '',
        city: loc.city || '',
        pincode: loc.pincode || '',
        latitude: hasCoords ? loc.latitude : undefined,
        longitude: hasCoords ? loc.longitude : undefined,
        accuracy: loc.accuracy ?? undefined,
        source: hasCoords ? LOCATION_SOURCES.CURRENT : LOCATION_SOURCES.MANUAL,
      },
      ignoreLimitError: true,
    });

    if (result.saved && !result.duplicate) {
      created += 1;
    } else {
      skipped += 1;
    }
  }

  return { scanned: complaints.length, created, skipped };
}

async function main() {
  try {
    await connectDB();
    const res = await backfillLocations();
    logger.info('Location backfill completed', res);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('Location backfill failed', { error: err });
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  backfillLocations,
};
