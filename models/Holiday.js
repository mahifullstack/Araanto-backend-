const mongoose = require('mongoose');

const holidaySchema = new mongoose.Schema(
  {
    date: { type: String, required: true, unique: true, match: /^\d{4}-\d{2}-\d{2}$/ },
    name: { type: String, required: true, trim: true, maxlength: 150 },
    isPaid: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

const Holiday = mongoose.model('Holiday', holidaySchema);
module.exports = { Holiday };
