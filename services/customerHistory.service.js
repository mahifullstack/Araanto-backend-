const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const {
  registerHistoryProvider,
  getHistoryProvider,
  RESERVED_SECTIONS,
} = require('./history');
const registrationProvider = require('./history/registration.provider');
const activityProvider = require('./history/activity.provider');
const enquiryProvider = require('./history/enquiry.provider');
const salesProvider = require('./history/sales.provider');
const complaintProvider = require('./history/complaint.provider');
const serviceProvider = require('./history/service.provider');
const challanProvider = require('./history/challan.provider');
const dispatchProvider = require('./history/dispatch.provider');
const repairProvider = require('./history/repair.provider');
const documentProvider = require('./history/document.provider');
const paymentProvider = require('./history/payment.provider');
const { findScopedCustomer } = require('./customer.service');

registerHistoryProvider(registrationProvider);
registerHistoryProvider(activityProvider);
registerHistoryProvider(enquiryProvider);
registerHistoryProvider(salesProvider);
registerHistoryProvider(complaintProvider);
registerHistoryProvider(serviceProvider);
registerHistoryProvider(challanProvider);
registerHistoryProvider(dispatchProvider);
registerHistoryProvider(repairProvider);
registerHistoryProvider(documentProvider);
registerHistoryProvider(paymentProvider);

async function getCustomerHistory({ actor, customerId, section = 'registration', page = 1, limit = 20 }) {
  // Enforce customer scoping first (out-of-scope returns 404)
  await findScopedCustomer({ actor, id: customerId });

  if (RESERVED_SECTIONS.includes(section)) {
    return {
      section,
      available: false,
      items: [],
      meta: { total: 0, page, limit, totalPages: 1 },
    };
  }

  const provider = getHistoryProvider(section);
  if (!provider) {
    throw new AppError(`Unknown history section: ${section}`, 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (
    actor.role !== ROLES.SUPER_ADMIN &&
    Array.isArray(provider.roles) &&
    !provider.roles.includes(actor.role)
  ) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }

  const result = await provider.fetch(customerId, page, limit, actor);

  return {
    section,
    available: true,
    items: result.items,
    meta: result.meta,
  };
}

module.exports = {
  getCustomerHistory,
  RESERVED_SECTIONS,
};
