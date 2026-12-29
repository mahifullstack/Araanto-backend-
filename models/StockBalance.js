const mongoose = require('mongoose');

const HOLDER_TYPES = Object.freeze(['GODOWN', 'ENGINEER']);

const stockBalanceSchema = new mongoose.Schema(
  {
    itemId: { type: mongoose.Schema.Types.ObjectId, ref: 'Item', required: true },
    holderType: { type: String, enum: HOLDER_TYPES, required: true },
    holderId: { type: mongoose.Schema.Types.ObjectId, required: true },
    quantityMilli: { type: Number, required: true, default: 0 },
  },
  {
    timestamps: true,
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

stockBalanceSchema.index({ itemId: 1, holderType: 1, holderId: 1 }, { unique: true });

const StockBalance = mongoose.model('StockBalance', stockBalanceSchema);

module.exports = { StockBalance, HOLDER_TYPES };
