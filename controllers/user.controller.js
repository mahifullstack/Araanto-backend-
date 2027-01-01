const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const userService = require('../services/user.service');

const createUser = asyncHandler(async (req, res) => {
  const user = await userService.createUser({
    actor: req.user,
    payload: req.body,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'User created successfully',
    data: { user },
  });
});

const listUsers = asyncHandler(async (req, res) => {
  const result = await userService.listUsers({
    actor: req.user,
    query: req.query,
  });

  return sendSuccess(res, {
    message: 'Users fetched successfully',
    data: { users: result.users },
    meta: result.meta,
  });
});

const getUserById = asyncHandler(async (req, res) => {
  const user = await userService.getUserById({
    actor: req.user,
    targetId: req.params.id,
  });

  return sendSuccess(res, {
    message: 'User fetched successfully',
    data: { user },
  });
});

const updateStatus = asyncHandler(async (req, res) => {
  const user = await userService.updateUserStatus({
    actor: req.user,
    targetId: req.params.id,
    status: req.body.status,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    message: 'User status updated',
    data: { user },
  });
});

const updatePermissions = asyncHandler(async (req, res) => {
  const user = await userService.updateUserPermissions({
    actor: req.user,
    targetId: req.params.id,
    permissions: req.body.permissions,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    message: 'User permissions updated',
    data: { user },
  });
});

const updateLoginMethod = asyncHandler(async (req, res) => {
  const user = await userService.updateUserLoginMethod({
    actor: req.user,
    targetId: req.params.id,
    loginMethod: req.body.loginMethod,
  });

  return sendSuccess(res, {
    message: 'User login method updated',
    data: { user },
  });
});

const resetPassword = asyncHandler(async (req, res) => {
  await userService.adminResetPassword({
    actor: req.user,
    targetId: req.params.id,
    temporaryPassword: req.body.temporaryPassword,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    message: 'User password reset; user must change password on next login',
    data: null,
  });
});

const updateRole = asyncHandler(async (req, res) => {
  const user = await userService.updateUserRole({
    actor: req.user,
    targetId: req.params.id,
    role: req.body.role,
    permissions: req.body.permissions,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    message: 'User role updated successfully',
    data: { user },
  });
});

module.exports = {
  createUser,
  listUsers,
  getUserById,
  updateStatus,
  updatePermissions,
  updateLoginMethod,
  updateRole,
  resetPassword,
};
