const mongoose = require('mongoose');

const LEDGER_ENTRY_TYPES = Object.freeze([
  'OPENING',
  'INVOICE',
  'CHALLAN',
  'PAYMENT',
  'CREDIT_NOTE',
  'DEBIT_ADJUSTMENT',
  'CREDIT_ADJUSTMENT',
  'REVERSAL',
]);

const ledgerEntrySchema = new mongoose.Schema(
  {
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    entryDate: { type: Date, required: true },
    type: { type: String, enum: LEDGER_ENTRY_TYPES, required: true },
    debitPaise: { type: Number, default: 0, min: 0 },
    creditPaise: { type: Number, default: 0, min: 0 },
    billType: { type: String, enum: ['PAKKA', 'KACHA', null], default: null },
    refModel: { type: String, default: null },
    refId: { type: mongoose.Schema.Types.ObjectId, default: null },
    refNo: { type: String, trim: true, default: '' },
    note: { type: String, trim: true, maxlength: 500, default: '' },
    sourceKey: { type: String, required: true, unique: true, trim: true },
    reversesEntryId: { type: mongoose.Schema.Types.ObjectId, ref: 'LedgerEntry', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        return ret;
      },
    },
  }
);

ledgerEntrySchema.index({ customerId: 1, entryDate: 1, createdAt: 1, _id: 1 });

const LedgerEntry = mongoose.model('LedgerEntry', ledgerEntrySchema);

module.exports = { LedgerEntry, LEDGER_ENTRY_TYPES };
