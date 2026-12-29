const { logger } = require('../config/logger');

const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;
const MINUTE_MS = 60_000;

/**
 * Safely computes (end - start) in milliseconds.
 * Returns null if either input is missing/invalid.
 * Logs a warning and returns null if the result is negative.
 */
function safeDiffMs(end, start, context = '') {
  if (!end || !start) return null;
  const endMs = end instanceof Date ? end.getTime() : new Date(end).getTime();
  const startMs = start instanceof Date ? start.getTime() : new Date(start).getTime();
  if (Number.isNaN(endMs) || Number.isNaN(startMs)) return null;

  const diff = endMs - startMs;
  if (diff < 0) {
    logger.warn('Negative duration detected', {
      context,
      start: new Date(startMs).toISOString(),
      end: new Date(endMs).toISOString(),
      diff,
    });
    return null;
  }
  return diff;
}

/**
 * Formats milliseconds into a compact human-readable label (e.g. "3d 4h", "5h 12m", "45m").
 */
function formatAgeLabel(ms) {
  if (ms === null || ms === undefined || Number.isNaN(ms) || ms < 0) return null;
  const days = Math.floor(ms / DAY_MS);
  const hours = Math.floor((ms % DAY_MS) / HOUR_MS);
  const minutes = Math.floor((ms % HOUR_MS) / MINUTE_MS);

  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${minutes}m`;
  return `${minutes}m`;
}

/**
 * Parses AGE_FILTER_PRESETS string like "0-1,1-5,6-10,11-30,31+" into structured buckets.
 */
function parseAgePresets(presetsStr = '0-1,1-5,6-10,11-30,31+') {
  return String(presetsStr)
    .split(',')
    .map((item) => item.trim())
    .filter(Boolean)
    .map((label) => {
      if (label.endsWith('+')) {
        const from = Number(label.slice(0, -1));
        if (!Number.isInteger(from) || from < 0) return null;
        return { label, from, to: null };
      }
      const parts = label.split('-').map((p) => p.trim());
      if (parts.length !== 2) return null;
      const from = Number(parts[0]);
      const to = Number(parts[1]);
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 0 || to < from) return null;
      return { label, from, to };
    })
    .filter(Boolean);
}

/**
 * Computes arithmetic mean of non-null numeric values, rounded to nearest integer.
 */
function computeAverage(values) {
  const valid = (values || []).filter((v) => typeof v === 'number' && !Number.isNaN(v) && v >= 0);
  if (valid.length === 0) return null;
  return Math.round(valid.reduce((sum, v) => sum + v, 0) / valid.length);
}

/**
 * Computes median of non-null numeric values, rounded to nearest integer.
 */
function computeMedian(values) {
  const valid = (values || [])
    .filter((v) => typeof v === 'number' && !Number.isNaN(v) && v >= 0)
    .sort((a, b) => a - b);
  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  if (valid.length % 2 === 1) return Math.round(valid[mid]);
  return Math.round((valid[mid - 1] + valid[mid]) / 2);
}

module.exports = {
  DAY_MS,
  HOUR_MS,
  MINUTE_MS,
  safeDiffMs,
  formatAgeLabel,
  parseAgePresets,
  computeAverage,
  computeMedian,
};
