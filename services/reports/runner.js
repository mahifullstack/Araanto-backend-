const { env } = require('../../config/env');
const { ERROR_CODES, ROLES, PERMISSIONS } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { getIstDayBounds, DAY_MS } = require('../../utils/dates');
const { ReportExportLog } = require('../../models/ReportExportLog');
const { getReportDefinition, userCanAccessReport } = require('./registry');
const { exportCsv } = require('./exporters/csv');
const { exportXlsx } = require('./exporters/xlsx');

function parseFilters(query = {}) {
  const filters = {
    from: query.from || null,
    to: query.to || null,
    employeeId: query.employeeId || null,
    customerId: query.customerId || null,
    categoryId: query.categoryId || null,
    area: query.area || null,
    godownId: query.godownId || null,
    status: query.status || null,
    includeCancelled: query.includeCancelled === 'true',
    dateRange: null,
  };

  if (filters.from || filters.to) {
    if (filters.from && filters.to && filters.from > filters.to) {
      throw new AppError('from date cannot be after to date', 422, ERROR_CODES.VALIDATION_ERROR);
    }
    if (filters.from && filters.to) {
      const days =
        Math.floor(
          (new Date(`${filters.to}T00:00:00Z`).getTime() - new Date(`${filters.from}T00:00:00Z`).getTime()) /
            DAY_MS
        ) + 1;
      if (days > env.REPORT_MAX_RANGE_DAYS) {
        throw new AppError(
          `Date range cannot exceed ${env.REPORT_MAX_RANGE_DAYS} days`,
          422,
          ERROR_CODES.RANGE_TOO_LARGE
        );
      }
    }
    filters.dateRange = {
      start: filters.from
        ? getIstDayBounds(new Date(`${filters.from}T12:00:00Z`)).startOfDay
        : new Date('2000-01-01T00:00:00Z'),
      end: filters.to
        ? getIstDayBounds(new Date(`${filters.to}T12:00:00Z`)).endOfDay
        : new Date('2100-01-01T00:00:00Z'),
    };
  }
  return filters;
}

async function runReport({ key, user, query = {} }) {
  const def = getReportDefinition(key);
  if (!def) throw new AppError(`Report "${key}" not found`, 404, ERROR_CODES.REPORT_NOT_FOUND);
  if (!userCanAccessReport(user, def)) {
    throw new AppError('You do not have permission to view this report', 403, ERROR_CODES.FORBIDDEN);
  }

  const filters = parseFilters(query);
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(200, Math.max(1, Number(query.limit) || 50));

  const result = await def.run({ filters, page, limit });
  return {
    meta: {
      reportKey: def.key,
      title: def.title,
      generatedAt: new Date().toISOString(),
      timezone: 'Asia/Kolkata',
      dateBasis: def.dateBasis,
      page,
      limit,
      total: result.total,
    },
    data: {
      columns: def.columns,
      rows: result.rows,
      summary: result.summary,
    },
  };
}

async function exportReport({ key, user, query = {}, format = 'csv' }) {
  const def = getReportDefinition(key);
  if (!def) throw new AppError(`Report "${key}" not found`, 404, ERROR_CODES.REPORT_NOT_FOUND);
  if (!userCanAccessReport(user, def)) {
    throw new AppError('You do not have permission to export this report', 403, ERROR_CODES.FORBIDDEN);
  }
  if (
    user.role !== ROLES.SUPER_ADMIN &&
    !(user.permissions || []).includes(PERMISSIONS.REPORTS_EXPORT)
  ) {
    throw new AppError('reports.export permission required', 403, ERROR_CODES.FORBIDDEN);
  }

  const filters = parseFilters(query);
  const maxRows = env.REPORT_MAX_EXPORT_ROWS || 10000;
  const result = await def.run({ filters, page: 1, limit: maxRows + 1 });
  if (result.total > maxRows) {
    throw new AppError(
      `Export exceeds limit of ${maxRows} rows. Please narrow your filters.`,
      422,
      ERROR_CODES.EXPORT_TOO_LARGE
    );
  }

  const buffer =
    format === 'xlsx'
      ? await exportXlsx(def.title, def.columns, result.rows)
      : exportCsv(def.columns, result.rows);

  await ReportExportLog.create({
    userId: user.id,
    reportKey: def.key,
    format,
    filters: { from: filters.from, to: filters.to, status: filters.status },
    rowCount: result.rows.length,
  });

  return {
    buffer,
    filename: `${def.key}.${format}`,
    contentType:
      format === 'xlsx'
        ? 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
        : 'text/csv; charset=utf-8',
  };
}

module.exports = { runReport, exportReport };
