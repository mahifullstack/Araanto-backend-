const mongoose = require('mongoose');

const godownSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    contactName: { type: String, trim: true, maxlength: 100, default: '' },
    contactMobile: { type: String, trim: true, maxlength: 20, default: '' },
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

const Godown = mongoose.model('Godown', godownSchema);

module.exports = { Godown };
