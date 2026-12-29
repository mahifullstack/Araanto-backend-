const providers = new Map();

const RESERVED_SECTIONS = Object.freeze([
  'complaints',
  'service',
  'challans',
  'documents',
  'payments',
]);

function registerHistoryProvider({ section, roles, fetch }) {
  providers.set(section, { section, roles, fetch });
}

function getHistoryProvider(section) {
  return providers.get(section) || null;
}

function listRegisteredSections() {
  return Array.from(providers.keys());
}

module.exports = {
  registerHistoryProvider,
  getHistoryProvider,
  listRegisteredSections,
  RESERVED_SECTIONS,
};
