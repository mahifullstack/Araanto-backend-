/**
 * Sends a standard success JSON envelope.
 */
function sendSuccess(res, { statusCode = 200, message = 'Success', data = null, meta } = {}) {
  const body = {
    success: true,
    message,
    data,
  };

  if (meta !== undefined) {
    body.meta = meta;
  }

  return res.status(statusCode).json(body);
}

/**
 * Sends a standard error JSON envelope.
 */
function sendError(
  res,
  {
    statusCode = 500,
    message = 'Internal server error',
    code = 'INTERNAL_ERROR',
    details,
    requestId,
  } = {}
) {
  const errorPayload = { code };
  if (details !== undefined) {
    errorPayload.details = details;
  }

  return res.status(statusCode).json({
    success: false,
    message,
    error: errorPayload,
    requestId: requestId || res.locals?.requestId || null,
  });
}

module.exports = {
  sendSuccess,
  sendError,
};
