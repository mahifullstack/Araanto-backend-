const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { OfficeLocation } = require('../models/OfficeLocation');

const listOffices = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.isActive === 'true') filter.isActive = true;
  if (req.query.isActive === 'false') filter.isActive = false;
  const items = await OfficeLocation.find(filter).sort({ name: 1 }).lean();
  return sendSuccess(res, { message: 'Office locations fetched', data: { items } });
});

const createOffice = asyncHandler(async (req, res) => {
  const { name, address, lat, lng, radiusMeters, isActive } = req.body;
  const office = await OfficeLocation.create({
    name,
    address,
    geo: { type: 'Point', coordinates: [lng, lat] },
    radiusMeters,
    isActive,
    createdBy: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Office location created',
    data: { office },
  });
});

const updateOffice = asyncHandler(async (req, res) => {
  const update = {};
  if (req.body.name !== undefined) update.name = req.body.name;
  if (req.body.address !== undefined) update.address = req.body.address;
  if (req.body.radiusMeters !== undefined) update.radiusMeters = req.body.radiusMeters;
  if (req.body.isActive !== undefined) update.isActive = req.body.isActive;
  if (req.body.lat !== undefined && req.body.lng !== undefined) {
    update.geo = { type: 'Point', coordinates: [req.body.lng, req.body.lat] };
  }

  const office = await OfficeLocation.findByIdAndUpdate(
    req.params.id,
    { $set: update },
    { new: true, runValidators: true }
  );
  if (!office) {
    throw new AppError('Office location not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return sendSuccess(res, { message: 'Office location updated', data: { office } });
});

const deactivateOffice = asyncHandler(async (req, res) => {
  const office = await OfficeLocation.findByIdAndUpdate(
    req.params.id,
    { $set: { isActive: false } },
    { new: true }
  );
  if (!office) {
    throw new AppError('Office location not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return sendSuccess(res, { message: 'Office location deactivated', data: { office } });
});

module.exports = {
  listOffices,
  createOffice,
  updateOffice,
  deactivateOffice,
};
