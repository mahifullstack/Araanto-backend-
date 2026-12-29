const authenticate = require('./authenticate');

/**
 * Allows anonymous requests, but validates the token (returning 401 on invalid/expired token)
 * when an Authorization header is provided.
 */
function optionalAuthenticate(req, res, next) {
  if (!req.headers.authorization) {
    req.user = null;
    return next();
  }
  return authenticate(req, res, next);
}

module.exports = optionalAuthenticate;
