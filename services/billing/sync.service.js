const crypto = require('crypto');
const { env } = require('../../config/env');
const { ERROR_CODES, ROLES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { withTransaction } = require('../../utils/transaction');
const { getFinancialYear } = require('../../utils/financialYear');
const {
  INVOICE_COLUMNS,
  PAYMENT_COLUMNS,
  rupeesTextToPaise,
  parseImportDate,
  parseCsvBuffer,
  parseXlsxBuffer,
  toCsvBuffer,
  toXlsxBuffer,
} = require('../../utils/spreadsheet');
const User = require('../../models/User');
const { Invoice, INVOICE_STATUS } = require('../../models/Invoice');
const { Payment } = require('../../models/Payment');
const { SyncRun, SYNC_RUN_STATUS } = require('../../models/SyncRun');
const { SyncRecord } = require('../../models/SyncRecord');
const { ExternalMapping } = require('../../models/ExternalMapping');
const { SyncOutbox } = require('../../models/SyncOutbox');
const { postLedgerEntry } = require('../ledger.service');
const { SYSTEM_KEY, matchCustomer, matchInvoice } = require('./matching.service');
const { getBillingAdapter } = require('./adapters');

function hashObject(obj) {
  return crypto.createHash('sha256').update(JSON.stringify(obj)).digest('hex');
}

function normaliseInvoiceRow(raw) {
  const externalRef = String(raw.externalRef || '').trim();
  const invoiceNo = String(raw.invoiceNo || '').trim();
  const billType = String(raw.billType || 'PAKKA').trim().toUpperCase();
  if (!['PAKKA', 'KACHA'].includes(billType)) throw new Error(`Invalid billType: ${billType}`);
  if (!invoiceNo && !externalRef) throw new Error('invoiceNo or externalRef is required');
  const invoiceDate = parseImportDate(raw.invoiceDate);
  if (!invoiceDate) throw new Error('invoiceDate is required');
  const dueDate = parseImportDate(raw.dueDate);

  const taxablePaise = rupeesTextToPaise(raw.taxable);
  const discountPaise = rupeesTextToPaise(raw.discount);
  const taxPaise = rupeesTextToPaise(raw.tax);
  const roundOffPaise = rupeesTextToPaise(raw.roundOff);
  const totalPaise = rupeesTextToPaise(raw.total);

  if (totalPaise < 0) throw new Error('total cannot be negative');

  return {
    externalRef: externalRef || invoiceNo,
    invoiceNo,
    billType,
    invoiceDate: invoiceDate.toISOString(),
    dueDate: dueDate ? dueDate.toISOString() : null,
    externalCustomerRef: String(raw.externalCustomerRef || '').trim(),
    customerMobile: String(raw.customerMobile || '').trim(),
    taxablePaise,
    discountPaise,
    taxPaise,
    roundOffPaise,
    totalPaise,
    status: String(raw.status || 'ISSUED').trim().toUpperCase(),
  };
}

async function getStatus() {
  const adapter = getBillingAdapter();
  const [lastSuccess, pendingOutbox, failedOutbox, deadOutbox, unmatchedCount] = await Promise.all([
    SyncRun.findOne({ status: SYNC_RUN_STATUS.SUCCESS }).sort({ finishedAt: -1 }).lean(),
    SyncOutbox.countDocuments({ status: 'PENDING' }),
    SyncOutbox.countDocuments({ status: 'FAILED' }),
    SyncOutbox.countDocuments({ status: 'DEAD' }),
    SyncRecord.countDocuments({ action: 'UNMATCHED', resolvedAt: null }),
  ]);
  return {
    adapter: adapter.name,
    direction: env.BILLING_SYNC_DIRECTION,
    enabled: env.BILLING_SYNC_ENABLED,
    lastSuccessAt: lastSuccess?.finishedAt || null,
    outbox: { pending: pendingOutbox, failed: failedOutbox, dead: deadOutbox },
    unmatchedCount,
  };
}

async function previewImport({ actor, file, entity = 'INVOICE' }) {
  if (!file) throw new AppError('File is required', 422, ERROR_CODES.VALIDATION_ERROR);
  const isXlsx = file.originalname?.toLowerCase().endsWith('.xlsx');
  const rows = isXlsx ? await parseXlsxBuffer(file.buffer) : parseCsvBuffer(file.buffer);
  if (rows.length > env.BILLING_IMPORT_MAX_ROWS) {
    throw new AppError(`File exceeds max row limit (${env.BILLING_IMPORT_MAX_ROWS})`, 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const fileHash = crypto.createHash('sha256').update(file.buffer).digest('hex');
  const run = await SyncRun.create({
    direction: 'PULL',
    adapter: 'file',
    trigger: 'IMPORT',
    entity,
    status: SYNC_RUN_STATUS.PREVIEW,
    counts: { total: rows.length, created: 0, updated: 0, skipped: 0, conflict: 0, unmatched: 0, failed: 0 },
    fileName: file.originalname || 'import',
    fileHash,
    startedAt: new Date(),
    startedBy: actor.id,
  });

  const records = [];
  for (let i = 0; i < rows.length; i += 1) {
    try {
      const normalised = normaliseInvoiceRow(rows[i]);
      records.push({
        runId: run._id,
        entity,
        externalRef: normalised.externalRef,
        rowNumber: i + 2,
        action: 'PREVIEW',
        data: normalised,
      });
    } catch (err) {
      records.push({
        runId: run._id,
        entity,
        externalRef: String(rows[i].externalRef || ''),
        rowNumber: i + 2,
        action: 'FAILED',
        errorCode: ERROR_CODES.VALIDATION_ERROR,
        errorMessage: err.message,
        data: rows[i],
      });
    }
  }
  await SyncRecord.insertMany(records);
  return { run, previewCount: records.length, failedPreviewCount: records.filter((r) => r.action === 'FAILED').length };
}

async function confirmImport({ actor, runId }) {
  const run = await SyncRun.findById(runId);
  if (!run) throw new AppError('Sync run not found', 404, ERROR_CODES.NOT_FOUND);
  if (run.confirmedAt) {
    throw new AppError('This import has already been confirmed', 409, ERROR_CODES.IMPORT_ALREADY_CONFIRMED);
  }

  const records = await SyncRecord.find({ runId: run._id }).sort({ rowNumber: 1 });
  const counts = { total: records.length, created: 0, updated: 0, skipped: 0, conflict: 0, unmatched: 0, failed: 0 };

  for (const rec of records) {
    if (rec.action === 'FAILED') {
      counts.failed += 1;
      continue;
    }

    const d = rec.data || {};
    try {
      const customer = await matchCustomer({
        externalCustomerRef: d.externalCustomerRef,
        customerMobile: d.customerMobile,
      });
      if (!customer) {
        rec.action = 'UNMATCHED';
        rec.errorMessage = 'Customer not found by mapping or mobile';
        await rec.save();
        counts.unmatched += 1;
        continue;
      }

      const { invoice: existing } = await matchInvoice({
        externalRef: d.externalRef,
        invoiceNo: d.invoiceNo,
        billType: d.billType,
      });

      const payloadHash = hashObject({
        externalRef: d.externalRef,
        invoiceNo: d.invoiceNo,
        customerId: customer._id.toString(),
        totalPaise: d.totalPaise,
        taxPaise: d.taxPaise,
      });

      if (existing) {
        if (existing.customerId.toString() !== customer._id.toString() || existing.totalPaise !== d.totalPaise) {
          rec.action = 'CONFLICT';
          rec.localId = existing._id;
          rec.errorMessage = 'Invoice exists with different customer or total';
          await rec.save();
          counts.conflict += 1;
          continue;
        }
        rec.action = 'SKIPPED';
        rec.localId = existing._id;
        await rec.save();
        counts.skipped += 1;
        continue;
      }

      await withTransaction(async (session) => {
        const invDate = new Date(d.invoiceDate);
        const [inv] = await Invoice.create(
          [
            {
              invoiceNo: d.invoiceNo || d.externalRef,
              billType: d.billType,
              financialYear: getFinancialYear(invDate),
              source: 'EXTERNAL',
              externalRef: d.externalRef,
              customerId: customer._id,
              customerSnapshot: {
                name: customer.name || '',
                mobile: customer.mobile || '',
              },
              invoiceDate: invDate,
              dueDate: d.dueDate ? new Date(d.dueDate) : null,
              items: [],
              taxablePaise: d.taxablePaise,
              discountPaise: d.discountPaise,
              taxPaise: d.taxPaise,
              roundOffPaise: d.roundOffPaise,
              totalPaise: d.totalPaise,
              status: INVOICE_STATUS.ISSUED,
              releasedToCustomer: false,
              createdBy: actor.id,
            },
          ],
          { session }
        );

        await postLedgerEntry(session, {
          customerId: customer._id,
          entryDate: invDate,
          type: 'INVOICE',
          debitPaise: inv.totalPaise,
          creditPaise: 0,
          billType: inv.billType,
          refModel: 'Invoice',
          refId: inv._id,
          refNo: inv.invoiceNo,
          note: `External invoice ${inv.invoiceNo}`,
          sourceKey: `EXT_INV:${d.externalRef}`,
          createdBy: actor.id,
        });

        await ExternalMapping.findOneAndUpdate(
          { system: SYSTEM_KEY, entity: 'INVOICE', externalRef: d.externalRef },
          { $set: { localId: inv._id, lastHash: payloadHash, lastSyncedAt: new Date() } },
          { upsert: true, session }
        );

        rec.action = 'CREATED';
        rec.localId = inv._id;
        await rec.save({ session });
      });

      counts.created += 1;
    } catch (err) {
      rec.action = 'FAILED';
      rec.errorMessage = err.message;
      await rec.save();
      counts.failed += 1;
    }
  }

  run.counts = counts;
  run.confirmedAt = new Date();
  run.finishedAt = new Date();
  run.status = counts.failed > 0 || counts.conflict > 0 || counts.unmatched > 0
    ? SYNC_RUN_STATUS.PARTIAL
    : SYNC_RUN_STATUS.SUCCESS;
  await run.save();

  return run;
}

async function mapUnmatchedCustomer({ actor, recordId, customerId }) {
  const rec = await SyncRecord.findById(recordId);
  if (!rec) throw new AppError('Sync record not found', 404, ERROR_CODES.NOT_FOUND);
  const cust = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER }).lean();
  if (!cust) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);

  const extRef = rec.data?.externalCustomerRef || rec.data?.customerMobile;
  if (!extRef) throw new AppError('No external customer reference on record', 422, ERROR_CODES.VALIDATION_ERROR);

  await ExternalMapping.findOneAndUpdate(
    { system: SYSTEM_KEY, entity: 'CUSTOMER', externalRef: extRef },
    { $set: { localId: cust._id, lastSyncedAt: new Date() } },
    { upsert: true }
  );
  rec.resolution = 'MAPPED';
  rec.resolvedBy = actor.id;
  rec.resolvedAt = new Date();
  await rec.save();
  return { mapped: true, externalRef: extRef, customerId: cust._id.toString() };
}

async function resolveConflict({ actor, recordId, decision, reason }) {
  const rec = await SyncRecord.findById(recordId);
  if (!rec || rec.action !== 'CONFLICT') {
    throw new AppError('Conflict record not found', 404, ERROR_CODES.NOT_FOUND);
  }
  rec.resolution = `${decision}: ${reason}`;
  rec.resolvedBy = actor.id;
  rec.resolvedAt = new Date();
  await rec.save();
  return rec;
}

async function getTemplate({ entity, format = 'csv' }) {
  const cols = entity === 'PAYMENT' ? PAYMENT_COLUMNS : INVOICE_COLUMNS;
  if (format === 'xlsx') {
    return {
      contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      filename: `${entity.toLowerCase()}-template.xlsx`,
      buffer: await toXlsxBuffer(entity, cols, []),
    };
  }
  return {
    contentType: 'text/csv; charset=utf-8',
    filename: `${entity.toLowerCase()}-template.csv`,
    buffer: toCsvBuffer(cols, []),
  };
}

async function exportData({ entity = 'INVOICE', format = 'csv' }) {
  if (entity === 'PAYMENT') {
    const docs = await Payment.find().sort({ paymentDate: -1 }).lean();
    const rows = docs.map((p) => ({
      externalRef: p.receiptNo,
      paymentDate: new Date(p.paymentDate).toISOString().slice(0, 10),
      amount: (p.amountPaise / 100).toFixed(2),
      mode: p.mode,
      referenceNo: p.referenceNo || '',
      externalCustomerRef: p.customerId.toString(),
      customerMobile: '',
      invoiceExternalRef: '',
    }));
    return format === 'xlsx'
      ? { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: 'payments.xlsx', buffer: await toXlsxBuffer('Payments', PAYMENT_COLUMNS, rows) }
      : { contentType: 'text/csv; charset=utf-8', filename: 'payments.csv', buffer: toCsvBuffer(PAYMENT_COLUMNS, rows) };
  }

  const docs = await Invoice.find().sort({ invoiceDate: -1 }).lean();
  const rows = docs.map((i) => ({
    externalRef: i.externalRef || i.invoiceNo || i._id.toString(),
    invoiceNo: i.invoiceNo || '',
    billType: i.billType,
    invoiceDate: new Date(i.invoiceDate).toISOString().slice(0, 10),
    dueDate: i.dueDate ? new Date(i.dueDate).toISOString().slice(0, 10) : '',
    externalCustomerRef: i.customerId.toString(),
    customerMobile: i.customerSnapshot?.mobile || '',
    taxable: (i.taxablePaise / 100).toFixed(2),
    discount: (i.discountPaise / 100).toFixed(2),
    tax: (i.taxPaise / 100).toFixed(2),
    roundOff: (i.roundOffPaise / 100).toFixed(2),
    total: (i.totalPaise / 100).toFixed(2),
    status: i.status,
  }));
  return format === 'xlsx'
    ? { contentType: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', filename: 'invoices.xlsx', buffer: await toXlsxBuffer('Invoices', INVOICE_COLUMNS, rows) }
    : { contentType: 'text/csv; charset=utf-8', filename: 'invoices.csv', buffer: toCsvBuffer(INVOICE_COLUMNS, rows) };
}

module.exports = {
  getStatus,
  previewImport,
  confirmImport,
  mapUnmatchedCustomer,
  resolveConflict,
  getTemplate,
  exportData,
};
