const { parse: parseCsvSync } = require('csv-parse/sync');
const ExcelJS = require('exceljs');

const INVOICE_COLUMNS = [
  'externalRef',
  'invoiceNo',
  'billType',
  'invoiceDate',
  'dueDate',
  'externalCustomerRef',
  'customerMobile',
  'taxable',
  'discount',
  'tax',
  'roundOff',
  'total',
  'status',
];

const PAYMENT_COLUMNS = [
  'externalRef',
  'paymentDate',
  'amount',
  'mode',
  'referenceNo',
  'externalCustomerRef',
  'customerMobile',
  'invoiceExternalRef',
];

/**
 * Neutralises formula-injection prefixes (=, +, -, @) for CSV/XLSX export.
 */
function neutraliseCell(value) {
  if (value === null || value === undefined) return '';
  const str = String(value);
  if (/^[=+\-@\t\r]/.test(str)) {
    return `'${str}`;
  }
  return str;
}

/**
 * Exact text -> integer paise conversion (never uses floating-point multiply).
 * Supports optional leading minus for roundOff.
 */
function rupeesTextToPaise(input) {
  if (input === null || input === undefined || String(input).trim() === '') return 0;
  const raw = String(input).trim();
  const match = /^(-?)(\d+)(?:\.(\d{1,2}))?$/.exec(raw);
  if (!match) {
    throw new Error(`Invalid rupee amount: "${raw}" (max 2 decimals)`);
  }
  const sign = match[1] === '-' ? -1 : 1;
  const whole = Number(match[2]);
  const frac = Number((match[3] || '').padEnd(2, '0'));
  return sign * (whole * 100 + frac);
}

/**
 * Parses DD-MM-YYYY or YYYY-MM-DD into a UTC Date.
 */
function parseImportDate(input) {
  if (!input) return null;
  const raw = String(input).trim();
  let m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(raw);
  if (m) {
    return new Date(`${m[1]}-${m[2]}-${m[3]}T00:00:00.000Z`);
  }
  m = /^(\d{2})-(\d{2})-(\d{4})$/.exec(raw);
  if (m) {
    return new Date(`${m[3]}-${m[2]}-${m[1]}T00:00:00.000Z`);
  }
  throw new Error(`Invalid date "${raw}" (use DD-MM-YYYY or YYYY-MM-DD)`);
}

function parseCsvBuffer(buffer) {
  const text = buffer.toString('utf8').replace(/^\uFEFF/, ''); // strip UTF-8 BOM
  return parseCsvSync(text, {
    columns: true,
    skip_empty_lines: true,
    trim: true,
  });
}

async function parseXlsxBuffer(buffer) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.load(buffer);
  const ws = wb.worksheets[0];
  if (!ws) return [];
  const headers = [];
  ws.getRow(1).eachCell((cell, col) => {
    headers[col] = String(cell.value || '').trim();
  });
  const rows = [];
  ws.eachRow((row, rowNumber) => {
    if (rowNumber === 1) return;
    const obj = {};
    let hasValue = false;
    row.eachCell((cell, col) => {
      const h = headers[col];
      if (!h) return;
      const val = cell.value && typeof cell.value === 'object' && 'text' in cell.value
        ? cell.value.text
        : cell.value;
      obj[h] = val === null || val === undefined ? '' : String(val).trim();
      if (obj[h] !== '') hasValue = true;
    });
    if (hasValue) rows.push(obj);
  });
  return rows;
}

function toCsvBuffer(columns, rows) {
  const header = columns.join(',');
  const lines = rows.map((row) =>
    columns
      .map((c) => {
        const safe = neutraliseCell(row[c]).replace(/"/g, '""');
        return `"${safe}"`;
      })
      .join(',')
  );
  return Buffer.from('\uFEFF' + [header, ...lines].join('\n'), 'utf8');
}

async function toXlsxBuffer(sheetName, columns, rows) {
  const wb = new ExcelJS.Workbook();
  const ws = wb.addWorksheet(sheetName);
  ws.addRow(columns);
  for (const r of rows) {
    ws.addRow(columns.map((c) => neutraliseCell(r[c])));
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}

module.exports = {
  INVOICE_COLUMNS,
  PAYMENT_COLUMNS,
  neutraliseCell,
  rupeesTextToPaise,
  parseImportDate,
  parseCsvBuffer,
  parseXlsxBuffer,
  toCsvBuffer,
  toXlsxBuffer,
};
