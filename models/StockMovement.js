const mongoose = require('mongoose');
const { HOLDER_TYPES } = require('./StockBalance');

const INWARD_TYPES = Object.freeze([
  'OPENING',
  'PURCHASE',
  'SUPPLIER_DELIVERY',
  'CUSTOMER_RETURN',
  'ENGINEER_RETURN',
  'ADJUSTMENT_IN',
]);

const OUTWARD_TYPES = Object.freeze([
  'INSTALLATION',
  'ENGINEER_ISSUE',
  'REPAIR_USE',
  'INTERNAL_USE',
  'DISPATCH',
  'CONSUMED',
  'ADJUSTMENT_OUT',
]);

const TRANSFER_TYPES = Object.freeze(['GODOWN_TRANSFER']);

const MOVEMENT_TYPES = Object.freeze([...INWARD_TYPES, ...OUTWARD_TYPES, ...TRANSFER_TYPES]);

const holderRefSchema = new mongoose.Schema(
  {
    holderType: { type: String, enum: HOLDER_TYPES, required: true },
    holderId: { type: mongoose.Schema.Types.ObjectId, required: true },
  },
  { _id: false }
);

const stockMovementSchema = new mongoose.Schema(
  {
    movementNo: { type: String, required: true, unique: true, trim: true },
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    quantityMilli: { type: Number, required: true, min: 1 },
    type: { type: String, enum: MOVEMENT_TYPES, required: true },
    from: { type: holderRefSchema, default: null },
    to: { type: holderRefSchema, default: null },
    movementDate: { type: Date, required: true, default: Date.now },
    ratePaise: { type: Number, default: null, min: 0 },
    supplierId: { type: mongoose.Schema.Types.ObjectId, ref: 'Supplier', default: null },
    challanId: { type: mongoose.Schema.Types.ObjectId, ref: 'Challan', default: null },
    challanNo: { type: String, trim: true, default: null },
    complaintId: { type: mongoose.Schema.Types.ObjectId, ref: 'Complaint', default: null },
    repairId: { type: mongoose.Schema.Types.ObjectId, ref: 'Repair', default: null },
    dispatchId: { type: mongoose.Schema.Types.ObjectId, ref: 'Dispatch', default: null },
    reference: { type: String, trim: true, maxlength: 150, default: '' },
    reason: { type: String, trim: true, maxlength: 500, default: '' },
    sourceKey: { type: String, required: true, unique: true, trim: true },
    reversesMovementId: { type: mongoose.Schema.Types.ObjectId, ref: 'StockMovement', default: null },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    createdAt: { type: Date, default: Date.now },
  },
  {
    versionKey: false,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        ret.quantity = ret.quantityMilli / 1000;
        return ret;
      },
    },
  }
);

stockMovementSchema.index({ itemId: 1, movementDate: -1 });
stockMovementSchema.index({ 'from.holderId': 1 });
stockMovementSchema.index({ 'to.holderId': 1 });
stockMovementSchema.index({ type: 1 });
stockMovementSchema.index({ challanNo: 1 });

const StockMovement = mongoose.model('StockMovement', stockMovementSchema);

module.exports = {
  StockMovement,
  INWARD_TYPES,
  OUTWARD_TYPES,
  TRANSFER_TYPES,
  MOVEMENT_TYPES,
};
