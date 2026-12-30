const mongoose = require('mongoose');

const shiftSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, unique: true, trim: true, maxlength: 120 },
    startTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    endTime: { type: String, required: true, match: /^\d{2}:\d{2}$/ },
    breakMinutes: { type: Number, default: 0, min: 0, max: 360 },
    graceMinutes: { type: Number, default: 0, min: 0, max: 180 },
    fullDayMinutes: { type: Number, required: true, min: 60, max: 1440 },
    halfDayMinutes: { type: Number, required: true, min: 30, max: 1440 },
    weeklyOffs: { type: [Number], default: [0] }, // 0=Sun..6=Sat
    isActive: { type: Boolean, default: true },
  },
  { timestamps: true, versionKey: false }
);

const Shift = mongoose.model('Shift', shiftSchema);
module.exports = { Shift };
