const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { CategoryMapping } = require('../models/CategoryMapping');
const { getTypeMeta } = require('../services/masterData/registry');

const getMapping = asyncHandler(async (req, res) => {
  const meta = getTypeMeta(req.params.sourceType);
  if (!meta) throw new AppError('Unknown sourceType', 404, ERROR_CODES.NOT_FOUND);
  const mapping = await CategoryMapping.findOne({
    sourceType: meta.type,
    categoryId: req.params.categoryId,
  })
    .populate('areaIds', 'code name isActive')
    .lean();
  return sendSuccess(res, {
    message: 'Category mapping fetched',
    data: {
      mapping: mapping || {
        sourceType: meta.type,
        categoryId: req.params.categoryId,
        areaIds: [],
        locationIds: [],
      },
    },
  });
});

const putMapping = asyncHandler(async (req, res) => {
  const meta = getTypeMeta(req.params.sourceType);
  if (!meta) throw new AppError('Unknown sourceType', 404, ERROR_CODES.NOT_FOUND);
  const mapping = await CategoryMapping.findOneAndUpdate(
    { sourceType: meta.type, categoryId: req.params.categoryId },
    {
      $set: {
        areaIds: req.body.areaIds || [],
        locationIds: req.body.locationIds || [],
        updatedBy: req.user.id,
      },
    },
    { upsert: true, new: true }
  );
  return sendSuccess(res, { message: 'Category mapping updated', data: { mapping } });
});

module.exports = { getMapping, putMapping };
