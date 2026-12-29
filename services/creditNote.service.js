const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const { withTransaction } = require('../utils/transaction');
const { getFinancialYear } = require('../utils/financialYear');
const { getNextSequence } = require('../utils/sequence');
const Counter = require('../models/Counter');
const { Invoice, INVOICE_STATUS } = require('../models/Invoice');
const { CreditNote } = require('../models/CreditNote');
const { postLedgerEntry } = require('./ledger.service');

async function issueCreditNote({ actor, invoiceId, payload }) {
  const date = payload.date ? new Date(payload.date) : new Date();
  const fy = getFinancialYear(date);
  await Counter.updateOne(
    { key: `creditNote:${fy}` },
    { $setOnInsert: { lastNumber: 0 } },
    { upsert: true }
  );

  return withTransaction(async (session) => {
    const inv = await Invoice.findById(invoiceId).session(session);
    if (!inv) throw new AppError('Invoice not found', 404, ERROR_CODES.NOT_FOUND);
    if (inv.status !== INVOICE_STATUS.ISSUED) {
      throw new AppError('Credit notes can only be issued for ISSUED invoices', 409, ERROR_CODES.INVOICE_LOCKED);
    }

    const unpaid = (inv.totalPaise || 0) - (inv.paidPaise || 0) - (inv.creditedPaise || 0);
    if (payload.amountPaise > unpaid) {
      throw new AppError(
        `Credit note (${payload.amountPaise}) exceeds unpaid invoice balance (${unpaid})`,
        409,
        ERROR_CODES.AMOUNT_EXCEEDS_BALANCE
      );
    }

    const seq = await getNextSequence(`creditNote:${fy}`);
    const creditNoteNo = `CN-${fy}-${String(seq).padStart(4, '0')}`;

    const [cn] = await CreditNote.create(
      [
        {
          creditNoteNo,
          invoiceId: inv._id,
          customerId: inv.customerId,
          date,
          amountPaise: payload.amountPaise,
          taxPaise: payload.taxPaise || 0,
          reason: payload.reason,
          status: 'ISSUED',
          createdBy: actor.id,
        },
      ],
      { session }
    );

    inv.creditedPaise = (inv.creditedPaise || 0) + payload.amountPaise;
    await inv.save({ session });

    await postLedgerEntry(session, {
      customerId: inv.customerId,
      entryDate: date,
      type: 'CREDIT_NOTE',
      debitPaise: 0,
      creditPaise: payload.amountPaise,
      billType: inv.billType,
      refModel: 'CreditNote',
      refId: cn._id,
      refNo: creditNoteNo,
      note: payload.reason,
      sourceKey: `CN:${cn._id}`,
      createdBy: actor.id,
    });

    return cn;
  });
}

const listCreditNotes = async () => CreditNote.find().sort({ date: -1 });

module.exports = { issueCreditNote, listCreditNotes };
