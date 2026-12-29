const mongoose = require('mongoose');

const REPAIR_LOCATION_TYPES = Object.freeze(['OFFICE', 'GODOWN', 'WORKSHOP', 'OTHER']);

const repairLocationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 100 },
    type: { type: String, enum: REPAIR_LOCATION_TYPES, required: true, default: 'WORKSHOP' },
    address: { type: String, trim: true, maxlength: 500, default: '' },
    contactPerson: { type: String, trim: true, maxlength: 100, default: '' },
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

const RepairLocation = mongoose.model('RepairLocation', repairLocationSchema);

module.exports = { RepairLocation, REPAIR_LOCATION_TYPES };
