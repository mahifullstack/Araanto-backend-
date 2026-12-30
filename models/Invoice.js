const mongoose = require('mongoose');

const BILL_TYPES = Object.freeze(['PAKKA', 'KACHA']);
const INVOICE_SOURCES = Object.freeze(['CREATED', 'UPLOADED', 'EXTERNAL']);
const INVOICE_STATUS = Object.freeze({ DRAFT: 'DRAFT', ISSUED: 'ISSUED', CANCELLED: 'CANCELLED' });
const INVOICE_STATUS_VALUES = Object.freeze(Object.values(INVOICE_STATUS));

const invoiceItemSchema = new mongoose.Schema(
  {
    description: { type: String, required: true, trim: true, maxlength: 300 },
    productId: { type: mongoose.Schema.Types.ObjectId, ref: 'Product', default: null },
    quantity: { type: Number, required: true, min: 0.001 },
    unit: { type: String, trim: true, maxlength: 20, default: 'NOS' },
    ratePaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxRatePercent: { type: Number, default: 0, min: 0, max: 100 },
    taxablePaise: { type: Number, required: true, min: 0 },
    taxPaise: { type: Number, required: true, min: 0 },
    lineTotalPaise: { type: Number, required: true, min: 0 },
  },
  { _id: false }
);

const invoiceSchema = new mongoose.Schema(
  {
    invoiceNo: { type: String, trim: true, default: null },
    billType: { type: String, enum: BILL_TYPES, required: true, default: 'PAKKA' },
    financialYear: { type: String, required: true, trim: true },
    source: { type: String, enum: INVOICE_SOURCES, default: 'CREATED' },
    externalRef: { type: String, trim: true, default: '' },
    customerId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, immutable: true },
    customerSnapshot: {
      name: { type: String, default: '' },
      companyName: { type: String, default: '' },
      address: { type: String, default: '' },
      gstNumber: { type: String, default: '' },
      mobile: { type: String, default: '' },
    },
    invoiceDate: { type: Date, required: true },
    dueDate: { type: Date, default: null },
    items: { type: [invoiceItemSchema], default: [] },
    taxablePaise: { type: Number, required: true, min: 0 },
    discountPaise: { type: Number, default: 0, min: 0 },
    taxPaise: { type: Number, default: 0, min: 0 },
    taxBreakup: {
      cgstPaise: { type: Number, default: 0 },
      sgstPaise: { type: Number, default: 0 },
      igstPaise: { type: Number, default: 0 },
    },
    roundOffPaise: { type: Number, default: 0, min: -100, max: 100 },
    totalPaise: { type: Number, required: true, min: 0 },
    paidPaise: { type: Number, default: 0, min: 0 },
    creditedPaise: { type: Number, default: 0, min: 0 },
    status: { type: String, enum: INVOICE_STATUS_VALUES, default: INVOICE_STATUS.DRAFT },
    links: {
      saleId: { type: mongoose.Schema.Types.ObjectId, ref: 'Sale', default: null },
      complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
      challanIds: { type: [mongoose.Schema.Types.ObjectId], ref: 'Challan', default: [] },
      assetId: { type: mongoose.Schema.Types.ObjectId, ref: 'Asset', default: null },
      salesPersonId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    },
    category: { type: String, trim: true, maxlength: 80, default: '' },
    releasedToCustomer: { type: Boolean, default: false },
    codAllowed: { type: Boolean, default: false },
    cancelReason: { type: String, trim: true, maxlength: 500, default: '' },
    history: {
      type: [
        {
          action: String,
          by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
          at: Date,
          note: String,
          _id: false,
        },
      ],
      default: [],
    },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    updatedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  {
    timestamps: true,
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        const bal = Math.max(0, (ret.totalPaise || 0) - (ret.paidPaise || 0) - (ret.creditedPaise || 0));
        ret.balancePaise = bal;
        if (ret.status === INVOICE_STATUS.ISSUED) {
          ret.paymentStatus =
            bal === 0 ? 'PAID' : (ret.paidPaise || 0) > 0 || (ret.creditedPaise || 0) > 0 ? 'PARTIALLY_PAID' : 'UNPAID';
          ret.isOverdue = Boolean(bal > 0 && ret.dueDate && new Date(ret.dueDate) < new Date());
        } else {
          ret.paymentStatus = null;
          ret.isOverdue = false;
        }
        return ret;
      },
    },
  }
);

invoiceSchema.index(
  { invoiceNo: 1, billType: 1 },
  { unique: true, partialFilterExpression: { invoiceNo: { $type: 'string' } } }
);
invoiceSchema.index({ customerId: 1, invoiceDate: -1 });
invoiceSchema.index({ status: 1 });
invoiceSchema.index({ dueDate: 1 });

const Invoice = mongoose.model('Invoice', invoiceSchema);

module.exports = { Invoice, BILL_TYPES, INVOICE_SOURCES, INVOICE_STATUS, INVOICE_STATUS_VALUES };
