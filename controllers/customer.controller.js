const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const asyncHandler = require('../utils/asyncHandler');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { sendSuccess } = require('../utils/response');
const { ALLOWED_PROFILE_PHOTO_TYPES } = require('../middlewares/upload');
const customerService = require('../services/customer.service');
const customerHistoryService = require('../services/customerHistory.service');

const CUSTOMER_UPLOAD_DIR = path.join(process.cwd(), 'public', 'uploads', 'customers');

async function saveProfilePhotoFile(file) {
  if (!file) return undefined;
  const ext = ALLOWED_PROFILE_PHOTO_TYPES[file.mimetype] || '.jpg';
  const filename = `${crypto.randomUUID()}${ext}`;
  await fs.promises.mkdir(CUSTOMER_UPLOAD_DIR, { recursive: true });
  await fs.promises.writeFile(path.join(CUSTOMER_UPLOAD_DIR, filename), file.buffer);
  return `/uploads/customers/${filename}`;
}

const createCustomer = asyncHandler(async (req, res) => {
  const payload = { ...req.body };
  if (req.file) {
    payload.profilePhoto = await saveProfilePhotoFile(req.file);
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
