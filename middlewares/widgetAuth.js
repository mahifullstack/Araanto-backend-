const asyncHandler = require('../utils/asyncHandler');
const authenticate = require('./authenticate');
const { verifyWidgetToken } = require('../services/widgetToken.service');

/**
 * Accepts READ-ONLY X-Widget-Token header OR standard Bearer JWT on GET widget routes only.
 */
const widgetAuth = asyncHandler(async (req, res, next) => {
  const widgetHeader = req.headers['x-widget-token'];
  if (widgetHeader) {
    req.user = await verifyWidgetToken(String(widgetHeader).trim());
    return next();
  }
  return authenticate(req, res, next);
});

module.exports = widgetAuth;
