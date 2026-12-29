const { env } = require('../config/env');
const { ERROR_CODES, ROLES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { getFinancialYear } = require('../utils/financialYear');
const { getNextSequence } = require('../utils/sequence');
const Counter = require('../models/Counter');
const User = require('../models/User');
const { CustomerProfile } = require('../models/CustomerProfile');
const { Challan, CHALLAN_STATUS } = require('../models/Challan');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { LedgerEntry } = require('../models/LedgerEntry');
const { calculateInvoiceTotals } = require('./invoiceCalculator.service');
const { postLedgerEntry } = require('./ledger.service');

async function ensureCounter(key) {
  await Counter.updateOne({ key }, { $setOnInsert: { lastNumber: 0 } }, { upsert: true });
}

async function generateInvoiceNo(billType, financialYear) {
  const prefix = billType === 'KACHA' ? env.INVOICE_PREFIX_KACHA : env.INVOICE_PREFIX_PAKKA;
  const seq = await getNextSequence(`invoice:${billType}:${financialYear}`);
  return `${prefix}-${financialYear}-${String(seq).padStart(4, '0')}`;
}

async function buildSnapshot(customerId) {
  const [user, profile] = await Promise.all([
    User.findOne({ _id: customerId, role: ROLES.CUSTOMER }).lean(),
    CustomerProfile.findOne({ userId: customerId }).lean(),
  ]);
  if (!user) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  return {
    name: user.name || '',
    companyName: profile?.companyName || '',
    address: profile?.address?.line1 || '',
    gstNumber: profile?.gstNumber || '',
    mobile: user.mobile || '',
  };
}

async function createDraft({ actor, payload }) {
  const snapshot = await buildSnapshot(payload.customerId);
  const invoiceDate = new Date(payload.invoiceDate);
  const financialYear = getFinancialYear(invoiceDate);
  const calc = calculateInvoiceTotals({
    items: payload.items,
    roundOffPaise: payload.roundOffPaise || 0,
    taxBreakup: payload.taxBreakup || null,
  });

  return Invoice.create({
    billType: payload.billType,
    financialYear,
    source: 'CREATED',
    customerId: payload.customerId,
    customerSnapshot: snapshot,
    invoiceDate,
    dueDate: payload.dueDate ? new Date(payload.dueDate) : null,
    items: calc.items,
    taxablePaise: calc.taxablePaise,
    discountPaise: calc.discountPaise,
    taxPaise: calc.taxPaise,
    taxBreakup: payload.taxBreakup || { cgstPaise: 0, sgstPaise: 0, igstPaise: 0 },
    roundOffPaise: calc.roundOffPaise,
    totalPaise: calc.totalPaise,
    status: INVOICE_STATUS.DRAFT,
    links: {
      saleId: payload.saleId || null,
      complaintId: payload.complaintId || null,
      challanIds: payload.challanIds || [],
      assetId: payload.assetId || null,
    },
    category: payload.category || '',
    createdBy: actor.id,
    updatedBy: actor.id,
    history: [{ action: 'CREATED', by: actor.id, at: new Date(), note: 'Draft invoice created' }],
  });
}

async function updateDraft({ actor, id, payload }) {
  const inv = await Invoice.findById(id);
  if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  if (inv.status !== INVOICE_STATUS.DRAFT) {
    throw new AppError('Only DRAFT invoices can be edited', 409, ERROR_CODES.INVOICE_LOCKED);
  }
  if (payload.items || payload.roundOffPaise !== undefined) {
    const calc = calculateInvoiceTotals({
      items: payload.items || inv.items,
      roundOffPaise: payload.roundOffPaise ?? inv.roundOffPaise,
      taxBreakup: inv.taxBreakup,
    });
    Object.assign(inv, calc);
  }
  if (payload.dueDate !== undefined) inv.dueDate = payload.dueDate ? new Date(payload.dueDate) : null;
  if (payload.category !== undefined) inv.category = payload.category;
  inv.updatedBy = actor.id;
  await inv.save();
  return inv;
}

async function issueInvoice({ actor, id }) {
  const pre = await Invoice.findById(id).lean();
  if (!pre) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  await ensureCounter(`invoice:${pre.billType}:${pre.financialYear}`);

  return withTransaction(async (session) => {
    const inv = await Invoice.findById(id).session(session);
    if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
    if (inv.status !== INVOICE_STATUS.DRAFT) {
      throw new AppError('Only DRAFT invoices can be issued', 409, ERROR_CODES.INVOICE_LOCKED);
    }

    const invoiceNo = await generateInvoiceNo(inv.billType, inv.financialYear);
    const now = new Date();
    inv.invoiceNo = invoiceNo;
    inv.status = INVOICE_STATUS.ISSUED;
    inv.updatedBy = actor.id;
    inv.history.push({ action: 'ISSUED', by: actor.id, at: now, note: `Issued as ${invoiceNo}` });
    await inv.save({ session });

    // Reverse any linked chargeable challan debit so customer is not charged twice
    for (const chId of inv.links?.challanIds || []) {
      const existingChallanDebit = await LedgerEntry.findOne({
        customerId: inv.customerId,
        type: 'CHALLAN',
        refId: chId,
      })
        .sort({ createdAt: -1 })
        .session(session);
      if (existingChallanDebit && existingChallanDebit.debitPaise > 0) {
        await postLedgerEntry(session, {
          customerId: inv.customerId,
          entryDate: inv.invoiceDate,
          type: 'REVERSAL',
          debitPaise: 0,
          creditPaise: existingChallanDebit.debitPaise,
          refModel: 'Challan',
          refId: chId,
          refNo: existingChallanDebit.refNo,
          note: `Challan charge superseded by invoice ${invoiceNo}`,
          sourceKey: `CHALLAN_INV_REV:${inv._id}:${chId}`,
          reversesEntryId: existingChallanDebit._id,
          createdBy: actor.id,
        });
      }
    }

    // Post invoice debit
    await postLedgerEntry(session, {
      customerId: inv.customerId,
      entryDate: inv.invoiceDate,
      type: 'INVOICE',
      debitPaise: inv.totalPaise,
      creditPaise: 0,
      billType: inv.billType,
      refModel: 'Invoice',
      refId: inv._id,
      refNo: invoiceNo,
      note: `Invoice ${invoiceNo}`,
      sourceKey: `INVOICE:${inv._id}`,
      createdBy: actor.id,
    });

    return inv;
  });
}

async function cancelInvoice({ actor, id, reason }) {
  return withTransaction(async (session) => {
    const inv = await Invoice.findById(id).session(session);
    if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
    if (inv.status === INVOICE_STATUS.CANCELLED) {
      throw new AppError('Invoice is already cancelled', 409, ERROR_CODES.INVOICE_LOCKED);
    }
    if ((inv.paidPaise || 0) > 0 || (inv.creditedPaise || 0) > 0) {
      throw new AppError(
        'Cannot cancel invoice with active payments or credit notes',
        409,
        ERROR_CODES.HAS_ACTIVE_PAYMENTS
      );
    }

    const wasIssued = inv.status === INVOICE_STATUS.ISSUED;
    const now = new Date();
    inv.status = INVOICE_STATUS.CANCELLED;
    inv.releasedToCustomer = false;
    inv.cancelReason = reason;
    inv.updatedBy = actor.id;
    inv.history.push({ action: 'CANCELLED', by: actor.id, at: now, note: reason });
    await inv.save({ session });

    if (wasIssued) {
      await postLedgerEntry(session, {
        customerId: inv.customerId,
        entryDate: now,
        type: 'REVERSAL',
        debitPaise: 0,
        creditPaise: inv.totalPaise,
        billType: inv.billType,
        refModel: 'Invoice',
        refId: inv._id,
        refNo: inv.invoiceNo,
        note: `Invoice cancelled: ${reason}`,
        sourceKey: `INVOICE_CANCEL:${inv._id}`,
        createdBy: actor.id,
      });

      // Re-post any superseded challan debits
      for (const chId of inv.links?.challanIds || []) {
        const ch = await Challan.findById(chId).session(session).lean();
        if (ch && ch.chargeable && ch.amount?.valuePaise > 0) {
          await postLedgerEntry(session, {
            customerId: ch.customerId,
            entryDate: now,
            type: 'CHALLAN',
            debitPaise: ch.amount.valuePaise,
            creditPaise: 0,
            refModel: 'Challan',
            refId: ch._id,
            refNo: ch.challanNo || '',
            note: `Challan charge restored after cancelling ${inv.invoiceNo}`,
            sourceKey: `CHALLAN_RESTORE:${inv._id}:${ch._id}`,
            createdBy: actor.id,
          });
        }
      }
    }

    return inv;
  });
}

async function setChallanCharge({ actor, challanId, chargeable, valuePaise }) {
  return withTransaction(async (session) => {
    const ch = await Challan.findById(challanId).session(session);
    if (!ch) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
    if (ch.status !== CHALLAN_STATUS.ISSUED) {
      throw new AppError('Challan must be ISSUED before setting charge', 409, ERROR_CODES.CHALLAN_NOT_ISSUED);
    }

    const oldVal = ch.chargeable ? ch.amount?.valuePaise || 0 : 0;
    const now = new Date();
    ch.chargeable = chargeable;
    ch.amount = { valuePaise, addedBy: actor.id, addedAt: now, note: 'Challan charge updated' };
    await ch.save({ session });

    const newVal = chargeable ? valuePaise : 0;
    if (oldVal > 0 && oldVal !== newVal) {
      await postLedgerEntry(session, {
        customerId: ch.customerId,
        entryDate: now,
        type: 'REVERSAL',
        debitPaise: 0,
        creditPaise: oldVal,
        refModel: 'Challan',
        refId: ch._id,
        refNo: ch.challanNo || '',
        note: 'Challan charge reversed for update',
        sourceKey: `CHALLAN_REV:${ch._id}:${now.getTime()}`,
        createdBy: actor.id,
      });
    }
    if (newVal > 0 && newVal !== oldVal) {
      await postLedgerEntry(session, {
        customerId: ch.customerId,
        entryDate: ch.challanDate || now,
        type: 'CHALLAN',
        debitPaise: newVal,
        creditPaise: 0,
        refModel: 'Challan',
        refId: ch._id,
        refNo: ch.challanNo || '',
        note: `Chargeable challan ${ch.challanNo || ''}`,
        sourceKey: `CHALLAN_CHG:${ch._id}:${now.getTime()}`,
        createdBy: actor.id,
      });
    }

    return ch;
  });
}

async function listInvoices({ query = {}, customerId = null }) {
  const filter = {};
  if (customerId) {
    filter.customerId = customerId;
    filter.status = INVOICE_STATUS.ISSUED;
    filter.releasedToCustomer = true;
  } else {
    if (query.customerId) filter.customerId = query.customerId;
    if (query.status) filter.status = query.status;
    if (query.billType) filter.billType = query.billType;
  }
  const page = Number(query.page) || 1;
  const limit = Number(query.limit) || 20;
  const [docs, total] = await Promise.all([
    Invoice.find(filter).sort({ invoiceDate: -1, createdAt: -1 }).skip((page - 1) * limit).limit(limit),
    Invoice.countDocuments(filter),
  ]);
  return {
    invoices: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getInvoiceById(id, customerId = null) {
  const filter = { _id: id };
  if (customerId) {
    filter.customerId = customerId;
    filter.status = INVOICE_STATUS.ISSUED;
    filter.releasedToCustomer = true;
  }
  const doc = await Invoice.findOne(filter);
  if (!doc) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

async function setRelease({ actor, id, releasedToCustomer }) {
  const inv = await Invoice.findById(id);
  if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
  if (releasedToCustomer && inv.status !== INVOICE_STATUS.ISSUED) {
    throw new AppError('Only ISSUED invoices can be released', 409, ERROR_CODES.INVOICE_LOCKED);
  }
  inv.releasedToCustomer = releasedToCustomer;
  inv.updatedBy = actor.id;
  await inv.save();
  return inv;
}

module.exports = {
  createDraft,
  updateDraft,
  issueInvoice,
  cancelInvoice,
  setChallanCharge,
  listInvoices,
  getInvoiceById,
  setRelease,
};
