const { toXlsxBuffer } = require('../../../utils/spreadsheet');
const { formatCellValue } = require('./csv');

async function exportXlsx(sheetName, columns, rows) {
  const keys = columns.map((c) => c.key);
  const formatted = rows.map((r) => {
    const out = {};
    for (const c of columns) {
      out[c.key] = formatCellValue(c, r[c.key]);
    }
    return out;
  });
  return toXlsxBuffer(String(sheetName || 'Report').slice(0, 31), keys, formatted);
}

module.exports = { exportXlsx };
