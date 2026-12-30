const { toCsvBuffer } = require('../../../utils/spreadsheet');

function formatCellValue(col, val) {
  if (val === null || val === undefined) return '';
  if (col.type === 'money') return (Number(val) / 100).toFixed(2);
  if (col.type === 'date' && val instanceof Date) return val.toISOString();
  return String(val);
}

function exportCsv(columns, rows) {
  const keys = columns.map((c) => c.key);
  const formatted = rows.map((r) => {
    const out = {};
    for (const c of columns) {
      out[c.key] = formatCellValue(c, r[c.key]);
    }
    return out;
  });
  return toCsvBuffer(keys, formatted);
}

module.exports = { exportCsv, formatCellValue };
