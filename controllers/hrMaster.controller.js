const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { Department } = require('../models/Department');
const { Designation } = require('../models/Designation');
const { Shift } = require('../models/Shift');

function makeCrud(Model, label) {
  return {
    list: asyncHandler(async (_req, res) => {
      const items = await Model.find({}).sort({ name: 1 }).lean();
      return sendSuccess(res, { message: `${label}s fetched`, data: { items } });
    }),
    create: asyncHandler(async (req, res) => {
      try {
        const doc = await Model.create(req.body);
        return sendSuccess(res, { statusCode: 201, message: `${label} created`, data: { item: doc } });
      } catch (err) {
        if (err && err.code === 11000) {
          throw new AppError(`${label} already exists`, 409, ERROR_CODES.DUPLICATE_RESOURCE);
        }
        throw err;
      }
    }),
    update: asyncHandler(async (req, res) => {
      try {
        const doc = await Model.findByIdAndUpdate(
          req.params.id,
          { $set: req.body },
          { new: true, runValidators: true }
        );
        if (!doc) throw new AppError(`${label} not found`, 404, ERROR_CODES.NOT_FOUND);
        return sendSuccess(res, { message: `${label} updated`, data: { item: doc } });
      } catch (err) {
        if (err && err.code === 11000) {
          throw new AppError(`${label} already exists`, 409, ERROR_CODES.DUPLICATE_RESOURCE);
        }
        throw err;
      }
    }),
  };
}

module.exports = {
  departments: makeCrud(Department, 'Department'),
  designations: makeCrud(Designation, 'Designation'),
  shifts: makeCrud(Shift, 'Shift'),
};
