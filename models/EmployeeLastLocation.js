const mongoose = require('mongoose');

const PERMISSION_STATUSES = Object.freeze([
  'GRANTED_ALWAYS',
  'GRANTED_WHILE_USING',
  'DENIED',
  'UNKNOWN',
]);

const employeeLastLocationSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    geo: {
      type: { type: String, enum: ['Point'], default: 'Point' },
      coordinates: { type: [Number], default: null },
    },
    accuracy: { type: Number, default: null },
    capturedAt: { type: Date, default: null },
    isMocked: { type: Boolean, default: false },
    permissionStatus: { type: String, enum: PERMISSION_STATUSES, default: 'UNKNOWN' },
    permissionReportedAt: { type: Date, default: null },
  },
  { timestamps: true, versionKey: false }
);

employeeLastLocationSchema.index({ geo: '2dsphere' }, { sparse: true });

const EmployeeLastLocation = mongoose.model('EmployeeLastLocation', employeeLastLocationSchema);

module.exports = { EmployeeLastLocation, PERMISSION_STATUSES };
