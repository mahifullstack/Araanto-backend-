const mongoose = require('mongoose');

const designationSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

const Designation = mongoose.model('Designation', designationSchema);
module.exports = { Designation };
