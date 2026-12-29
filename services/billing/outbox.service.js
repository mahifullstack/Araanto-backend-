const { SyncOutbox } = require('../../models/SyncOutbox');
const { ExternalMapping } = require('../../models/ExternalMapping');
const { Invoice } = require('../../models/Invoice');
const { Payment } = require('../../models/Payment');
const { getBillingAdapter } = require('./adapters');
const { SYSTEM_KEY } = require('./matching.service');

const MAX_ATTEMPTS = 8;

async function enqueueOutboxEvent({ entity, localId, event, version = 1, session = null }) {
  const opts = session ? { session } : {};
  const existing = await SyncOutbox.findOne({ entity, localId, event, version }, null, opts);
  if (existing) return existing;
  const [doc] = await SyncOutbox.create([{ entity, localId, event, version, status: 'PENDING' }], opts);
  return doc;
}

async function processOutboxItem(outboxId, adapterOverride = null) {
  const item = await SyncOutbox.findById(outboxId);
  if (!item || item.status === 'SENT' || item.status === 'DEAD') return item;

  const adapter = getBillingAdapter(adapterOverride);
  try {
    let result;
    if (item.entity === 'INVOICE') {
      const inv = await Invoice.findById(item.localId);
      if (!inv) throw new Error('Invoice not found');
      result = await adapter.pushInvoice(inv);
      inv.externalRef = result.externalRef;
      await inv.save();
    } else {
      const pay = await Payment.findById(item.localId);
      if (!pay) throw new Error('Payment not found');
      result = await adapter.pushPayment(pay);
    }

    item.status = 'SENT';
    item.externalRef = result.externalRef;
    item.attempts += 1;
    item.lastError = '';
    await item.save();

    await ExternalMapping.findOneAndUpdate(
      { system: SYSTEM_KEY, entity: item.entity, localId: item.localId },
      { $set: { externalRef: result.externalRef, lastSyncedAt: new Date() } },
      { upsert: true }
    );
    return item;
  } catch (err) {
    item.attempts += 1;
    item.lastError = err.message;
    if (item.attempts >= MAX_ATTEMPTS) {
      item.status = 'DEAD';
    } else {
      item.status = 'FAILED';
      const delayMs = Math.min(60_000 * Math.pow(2, item.attempts - 1), 3600_000);
      item.nextAttemptAt = new Date(Date.now() + delayMs);
    }
    await item.save();
    return item;
  }
}

module.exports = { enqueueOutboxEvent, processOutboxItem };
