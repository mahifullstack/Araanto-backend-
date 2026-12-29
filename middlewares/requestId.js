const crypto = require('crypto');

/**
 * Attaches a correlation requestId to req, res.locals, and X-Request-Id response header.
 */
function requestId(req, res, next) {
  const incoming = req.headers['x-request-id'];
  const id =
    typeof incoming === 'string' && incoming.trim().length > 0
      ? incoming.trim()
      : crypto.randomUUID();

  req.requestId = id;
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);

  next();
}

module.exports = requestId;
