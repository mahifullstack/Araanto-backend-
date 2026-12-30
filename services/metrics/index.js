const taskMetrics = require('./task.metrics');
const serviceMetrics = require('./service.metrics');
const feedbackMetrics = require('./feedback.metrics');
const attendanceMetrics = require('./attendance.metrics');
const salesMetrics = require('./sales.metrics');

const ALL_PROVIDERS = [
  ...taskMetrics,
  ...serviceMetrics,
  ...feedbackMetrics,
  ...attendanceMetrics,
  ...salesMetrics,
];

const PROVIDER_MAP = new Map(ALL_PROVIDERS.map((p) => [p.key, p]));

function listMetrics() {
  return ALL_PROVIDERS.map((p) => ({
    key: p.key,
    label: p.label,
    unit: p.unit,
    appliesToRoles: p.appliesToRoles,
    betterWhen: p.betterWhen,
    note: p.note || '',
    available: Boolean(p.available()),
  }));
}

function getProvider(key) {
  return PROVIDER_MAP.get(key) || null;
}

function getProvidersForRole(role) {
  return ALL_PROVIDERS.filter((p) => p.appliesToRoles.includes(role));
}

function computeAchievement(actual, target, betterWhen = 'HIGHER') {
  if (actual === null || actual === undefined || target === null || target === undefined) {
    return null;
  }
  if (betterWhen === 'LOWER') {
    if (actual === 0) return null;
    return Math.round((target / actual) * 10000) / 100;
  }
  if (target === 0) return null;
  return Math.round((actual / target) * 10000) / 100;
}

module.exports = {
  ALL_PROVIDERS,
  listMetrics,
  getProvider,
  getProvidersForRole,
  computeAchievement,
};
