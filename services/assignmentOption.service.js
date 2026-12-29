const AssignmentOption = require('../models/AssignmentOption');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');

const MAX_ACTIVE_OPTIONS = 5;

async function listOptions() {
  return AssignmentOption.find({}).sort({ sortOrder: 1, createdAt: 1 });
}

async function createOption(payload) {
  const activeCount = await AssignmentOption.countDocuments({ isActive: true });
  if (activeCount >= MAX_ACTIVE_OPTIONS) {
    throw new AppError(
      `Maximum ${MAX_ACTIVE_OPTIONS} active assignment options allowed`,
      409,
      ERROR_CODES.OPTION_LIMIT_REACHED
    );
  }

  try {
    return await AssignmentOption.create({
      label: payload.label,
      description: payload.description || '',
      sortOrder: payload.sortOrder ?? 0,
      isActive: true,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Assignment option label already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function updateOption(id, payload) {
  const option = await AssignmentOption.findById(id);
  if (!option) {
    throw new AppError('Assignment option not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.isActive === true && !option.isActive) {
    const activeCount = await AssignmentOption.countDocuments({ isActive: true });
    if (activeCount >= MAX_ACTIVE_OPTIONS) {
      throw new AppError(
        `Maximum ${MAX_ACTIVE_OPTIONS} active assignment options allowed`,
        409,
        ERROR_CODES.OPTION_LIMIT_REACHED
      );
    }
  }

  if (payload.label !== undefined) option.label = payload.label;
  if (payload.description !== undefined) option.description = payload.description;
  if (payload.sortOrder !== undefined) option.sortOrder = payload.sortOrder;
  if (payload.isActive !== undefined) option.isActive = payload.isActive;

  try {
    await option.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Assignment option label already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }

  return option;
}

module.exports = {
  listOptions,
  createOption,
  updateOption,
};
