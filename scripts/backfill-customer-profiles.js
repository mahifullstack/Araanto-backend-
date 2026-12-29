const mongoose = require('mongoose');
require('../config/env');
const connectDB = require('../config/db');
const { logger } = require('../config/logger');
const { ROLES, PERMISSIONS } = require('../config/constants');
const User = require('../models/User');
const { CustomerProfile, CUSTOMER_SOURCES } = require('../models/CustomerProfile');

/**
 * Idempotently creates missing CustomerProfile records for existing CUSTOMER users
 * and grants catalog.manage, enquiry.manage, customer.view, customer.manage to existing ADMIN users.
 */
async function backfillCustomerProfiles() {
  const customers = await User.find({ role: ROLES.CUSTOMER }).select('_id email createdBy');
  let createdProfiles = 0;

  for (const customer of customers) {
    // eslint-disable-next-line no-await-in-loop
    const exists = await CustomerProfile.exists({ userId: customer._id });
    if (!exists) {
      // eslint-disable-next-line no-await-in-loop
      await CustomerProfile.create({
        userId: customer._id,
        email: customer.email || null,
        source: customer.createdBy ? CUSTOMER_SOURCES.ADMIN : CUSTOMER_SOURCES.SELF,
        createdBy: customer.createdBy || null,
        updatedBy: customer.createdBy || null,
      });
      createdProfiles += 1;
    }
  }

  const adminUpdate = await User.updateMany(
    { role: ROLES.ADMIN },
    {
      $addToSet: {
        permissions: {
          $each: [
            PERMISSIONS.CATALOG_MANAGE,
            PERMISSIONS.ENQUIRY_MANAGE,
            PERMISSIONS.CUSTOMER_VIEW,
            PERMISSIONS.CUSTOMER_MANAGE,
            PERMISSIONS.SALES_VIEW,
            PERMISSIONS.SALES_MANAGE,
            PERMISSIONS.COMPLAINT_VIEW,
            PERMISSIONS.COMPLAINT_MANAGE,
            PERMISSIONS.ASSIGNMENT_MANAGE,
            PERMISSIONS.TASK_VIEW,
            PERMISSIONS.TASK_MANAGE,
          ],
        },
      },
    }
  );

  return {
    scannedCustomers: customers.length,
    createdProfiles,
    updatedAdmins: adminUpdate.modifiedCount || 0,
  };
}

async function main() {
  try {
    await connectDB();
    const result = await backfillCustomerProfiles();
    logger.info('Backfill completed', result);
    await mongoose.disconnect();
    process.exit(0);
  } catch (err) {
    logger.error('Backfill failed', { error: err });
    await mongoose.disconnect().catch(() => {});
    process.exit(1);
  }
}

if (require.main === module) {
  main();
}

module.exports = {
  backfillCustomerProfiles,
};
