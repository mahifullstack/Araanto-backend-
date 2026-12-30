const { ROLES, PERMISSIONS } = require('../../config/constants');
const customerReports = require('./definitions/customers');
const taskReports = require('./definitions/tasks');
const employeeReports = require('./definitions/employees');
const inventoryReports = require('./definitions/inventory');
const repairReports = require('./definitions/repairs');
const accountReports = require('./definitions/accounts');

const ALL_REPORTS = [
  ...customerReports,
  ...taskReports,
  ...employeeReports,
  ...inventoryReports,
  ...repairReports,
  ...accountReports,
];

const REPORT_MAP = new Map(ALL_REPORTS.map((r) => [r.key, r]));

function userCanAccessReport(user, report) {
  if (!user) return false;
  if (user.role === ROLES.SUPER_ADMIN) return true;
  if ([ROLES.CUSTOMER, ROLES.ENGINEER].includes(user.role)) return false;

  const perms = new Set(user.permissions || []);
  if (!perms.has(PERMISSIONS.REPORTS_VIEW)) return false;
  return (report.permissions || []).every((p) => perms.has(p));
}

function listAccessibleReports(user) {
  return ALL_REPORTS.filter((r) => userCanAccessReport(user, r)).map((r) => ({
    key: r.key,
    title: r.title,
    category: r.category,
    dateBasis: r.dateBasis,
    permissions: r.permissions,
    columns: r.columns,
  }));
}

function getReportDefinition(key) {
  return REPORT_MAP.get(key) || null;
}

module.exports = {
  ALL_REPORTS,
  userCanAccessReport,
  listAccessibleReports,
  getReportDefinition,
};
