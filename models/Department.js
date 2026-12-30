const mongoose = require('mongoose');

const departmentSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

const Department = mongoose.model('Department', departmentSchema);
module.exports = { Department };
