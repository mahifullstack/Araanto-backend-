const mongoose = require('mongoose');

const creditNoteSchema = new mongoose.Schema(
  {
    creditNoteNo: { type: String, required: true, unique: true, trim: true },
    invoiceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Invoice', required: true },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    date: { type: Date, required: true },
    amountPaise: { type: Number, required: true, min: 1 },
    taxPaise: { type: Number, default: 0, min: 0 },
    reason: { type: String, required: true, trim: true, maxlength: 500 },
    status: { type: String, enum: ['ISSUED', 'CANCELLED'], default: 'ISSUED' },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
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

const CreditNote = mongoose.model('CreditNote', creditNoteSchema);

module.exports = { CreditNote };
