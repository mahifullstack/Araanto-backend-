const crypto = require('crypto');
const fs = require('fs/promises');
const path = require('path');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { env } = require('../config/env');
const { ERROR_CODES } = require('../config/constants');
const { sendSuccess } = require('../utils/response');
const { ALLOWED_PROFILE_PHOTO_TYPES } = require('../middlewares/upload');
const storage = require('../services/storage');
const customerService = require('../services/customer.service');
const customerHistoryService = require('../services/customerHistory.service');

const LOCAL_PROFILE_PHOTO_DIR = path.join(process.cwd(), 'storage', 'profilephoto');

async function saveProfilePhotoBuffer(buffer, mimeType) {
  const ext = ALLOWED_PROFILE_PHOTO_TYPES[mimeType] || '.jpg';
  const filename = `${crypto.randomUUID()}${ext}`;
  const relativeKey = `profilephoto/${filename}`;

  if (storage.isBlobEnabled && storage.isBlobEnabled()) {
    return storage.save(relativeKey, buffer, { contentType: mimeType });
  }

  await fs.mkdir(LOCAL_PROFILE_PHOTO_DIR, { recursive: true });
  await fs.writeFile(path.join(LOCAL_PROFILE_PHOTO_DIR, filename), buffer);
  return `/storage/profilephoto/${filename}`;
}

async function saveProfilePhotoFile(file) {
  if (!file) return undefined;
  return saveProfilePhotoBuffer(file.buffer, file.mimetype);
}

async function saveBase64ProfilePhoto(dataUri) {
  const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/i.exec(dataUri);
  if (!match) {
    throw new AppError(
      'Invalid base64 image. Only JPG, PNG, and WEBP are allowed.',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const mimeType = match[1].toLowerCase();
  const buffer = Buffer.from(match[2].replace(/\s+/g, ''), 'base64');
  const maxBytes = env.PRODUCT_IMAGE_MAX_MB * 1024 * 1024;
  if (buffer.length > maxBytes) {
    throw new AppError(
      `Profile photo exceeds maximum size of ${env.PRODUCT_IMAGE_MAX_MB}MB`,
      413,
      ERROR_CODES.FILE_TOO_LARGE
    );
  }
  return saveProfilePhotoBuffer(buffer, mimeType);
}

const createCustomer = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (req.file) {
    payload.profilePhoto = await saveProfilePhotoFile(req.file);
  } else if (typeof payload.profilePhoto === 'string' && payload.profilePhoto.startsWith('data:image/')) {
    payload.profilePhoto = await saveBase64ProfilePhoto(payload.profilePhoto);
  }
  const customer = await customerService.createCustomer({
    actor: req.user,
    payload,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Customer created successfully',
    data: { customer },
  });
});

const listCustomers = asyncHandler(async (req, res) => {
  const result = await customerService.listCustomers({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Customers fetched successfully',
    data: { customers: result.customers },
    meta: result.meta,
  });
});

const getSummary = asyncHandler(async (req, res) => {
  const summary = await customerService.getCustomersSummary({ actor: req.user });
  return sendSuccess(res, {
    message: 'Customer summary fetched successfully',
    data: { summary },
  });
});

const getCustomerById = asyncHandler(async (req, res) => {
  const customer = await customerService.getCustomerById({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Customer fetched successfully',
    data: { customer },
  });
});

const updateCustomer = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (req.file) {
    payload.profilePhoto = await saveProfilePhotoFile(req.file);
  } else if (typeof payload.profilePhoto === 'string' && payload.profilePhoto.startsWith('data:image/')) {
    payload.profilePhoto = await saveBase64ProfilePhoto(payload.profilePhoto);
  }
  if (Object.keys(payload).length === 0) {
    throw new AppError(
      'At least one field or profilePhoto must be provided for update',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
  const customer = await customerService.updateCustomer({
    actor: req.user,
    id: req.params.id,
    payload,
  });
  return sendSuccess(res, {
    message: 'Customer updated successfully',
    data: { customer },
  });
});

const updateType = asyncHandler(async (req, res) => {
  const customer = await customerService.updateCustomerType({
    actor: req.user,
    id: req.params.id,
    customerType: req.body.customerType,
  });
  return sendSuccess(res, {
    message: 'Customer type updated successfully',
    data: { customer },
  });
});

const updateMobile = asyncHandler(async (req, res) => {
  const customer = await customerService.updateCustomerMobile({
    actor: req.user,
    id: req.params.id,
    mobile: req.body.mobile,
  });
  return sendSuccess(res, {
    message: 'Customer mobile updated successfully',
    data: { customer },
  });
});

const updateStatus = asyncHandler(async (req, res) => {
  const customer = await customerService.updateCustomerStatus({
    actor: req.user,
    id: req.params.id,
    status: req.body.status,
  });
  return sendSuccess(res, {
    message: 'Customer status updated successfully',
    data: { customer },
  });
});

const getHistory = asyncHandler(async (req, res) => {
  const result = await customerHistoryService.getCustomerHistory({
    actor: req.user,
    customerId: req.params.id,
    section: req.query.section || 'registration',
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Customer history fetched successfully',
    data: result,
  });
});

module.exports = {
  createCustomer,
  listCustomers,
  getSummary,
  getCustomerById,
  updateCustomer,
  updateType,
  updateMobile,
  updateStatus,
  getHistory,
};
