const mongoose = require('mongoose');

const SERVICE_ICON_KEYS = Object.freeze([
  'cctv',
  'smart_board',
  'wifi',
  'intercom',
  'wiring',
  'router',
  'other',
]);

const serviceCategorySchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      maxlength: 80,
    },
    color: {
      type: String,
      required: true,
      match: /^#[0-9A-Fa-f]{6}$/,
      default: '#3B82F6',
    },
    iconKey: {
      type: String,
      enum: SERVICE_ICON_KEYS,
      default: 'other',
    },
    sortOrder: {
      type: Number,
      default: 0,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        ret.id = ret._id.toString();
        delete ret._id;
        delete ret.__v;
        return ret;
      },
    },
  }
);

const ServiceCategory = mongoose.model('ServiceCategory', serviceCategorySchema);

module.exports = {
  ServiceCategory,
  SERVICE_ICON_KEYS,
};
