const winston = require('winston');
const { env } = require('./env');

const SENSITIVE_KEYS = new Set([
  'password',
  'newpassword',
  'currentpassword',
  'passwordhash',
  'otp',
  'token',
  'accesstoken',
  'refreshtoken',
  'challengetoken',
  'authorization',
  'cookie',
  'cookies',
  'secret',
]);

/**
 * Recursively redacts sensitive keys from log metadata.
 */
function redactSensitive(value, seen = new WeakSet()) {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      ...(env.NODE_ENV !== 'production' ? { stack: value.stack } : {}),
    };
  }

  if (seen.has(value)) {
    return '[Circular]';
  }
  seen.add(value);

  if (Array.isArray(value)) {
    return value.map((item) => redactSensitive(item, seen));
  }

  const sanitized = {};
  for (const [key, val] of Object.entries(value)) {
    if (SENSITIVE_KEYS.has(key.toLowerCase())) {
      sanitized[key] = '[REDACTED]';
    } else {
      sanitized[key] = redactSensitive(val, seen);
    }
  }
  return sanitized;
}

const redactFormat = winston.format((info) => {
  const cleaned = redactSensitive(info);
  return Object.assign(info, cleaned);
});

const logger = winston.createLogger({
  level: env.NODE_ENV === 'production' ? 'info' : 'debug',
  silent: env.NODE_ENV === 'test',
  format: winston.format.combine(
    winston.format.timestamp(),
    redactFormat(),
    winston.format.errors({ stack: env.NODE_ENV !== 'production' }),
    winston.format.json()
  ),
  transports: [
    new winston.transports.Console({
      format:
        env.NODE_ENV === 'production'
          ? winston.format.json()
          : winston.format.combine(winston.format.colorize(), winston.format.simple()),
    }),
  ],
});

module.exports = {
  logger,
  redactSensitive,
};
