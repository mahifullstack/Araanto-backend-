const mongoose = require('mongoose');

const supplierSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true, maxlength: 120 },
    mobile: { type: String, trim: true, maxlength: 20, default: '' },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    gstNumber: { type: String, trim: true, uppercase: true, maxlength: 20, default: '' },
    isActive: { type: Boolean, default: true },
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

const Supplier = mongoose.model('Supplier', supplierSchema);

module.exports = { Supplier };
