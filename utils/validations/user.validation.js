const mongoose = require('mongoose');
const { z } = require('zod');
const {
  ROLES,
  ROLE_VALUES,
  LOGIN_METHOD_VALUES,
  USER_STATUS_VALUES,
  PERMISSION_VALUES,
  ERROR_CODES,
} = require('../../config/constants');
const AppError = require('../AppError');
const {
  mobileSchema,
  emailSchema,
  passwordSchema,
  loginIdSchema,
} = require('./auth.validation');

const CREATABLE_ROLES = [
  ROLES.ADMIN,
  ROLES.SALES,
  ROLES.ENGINEER,
  ROLES.CUSTOMER,
  ROLES.ACCOUNTANT,
];

const createUserSchema = z
  .object({
    name: z.string({ required_error: 'Name is required' }).trim().min(2).max(100),
    role: z.enum(CREATABLE_ROLES, { required_error: 'Role is required' }),
    mobile: mobileSchema,
    email: emailSchema.optional(),
    loginId: loginIdSchema.optional(),
    password: passwordSchema.optional(),
    loginMethod: z.enum(LOGIN_METHOD_VALUES).optional(),
    permissions: z.array(z.enum(PERMISSION_VALUES)).optional(),
  })
  .strict();

const listUsersQuerySchema = z
  .object({
    role: z.enum(ROLE_VALUES).optional(),
    status: z.enum(USER_STATUS_VALUES).optional(),
    search: z.string().trim().max(100).optional(),
    page: z.coerce.number().int().min(1).default(1),
    limit: z.coerce.number().int().min(1).max(100).default(20),
  })
  .strict();

const updateStatusSchema = z
  .object({
    status: z.enum(USER_STATUS_VALUES),
  })
  .strict();

const updatePermissionsSchema = z
  .object({
    permissions: z.array(z.enum(PERMISSION_VALUES)),
  })
  .strict();

const updateLoginMethodSchema = z
  .object({
    loginMethod: z.enum(LOGIN_METHOD_VALUES),
  })
  .strict();

const updateRoleSchema = z
  .object({
    role: z.enum(CREATABLE_ROLES, { required_error: 'Role is required' }),
    permissions: z.array(z.enum(PERMISSION_VALUES)).optional(),
  })
  .strict();

const adminResetPasswordSchema = z
  .object({
    temporaryPassword: passwordSchema,
  })
  .strict();

function validateObjectIdParam(paramName = 'id') {
  return function validateIdMiddleware(req, _res, next) {
    const id = req.params[paramName];
    if (!mongoose.Types.ObjectId.isValid(id)) {
      return next(new AppError('Invalid user ID', 400, ERROR_CODES.INVALID_ID));
    }
    return next();
  };
}

module.exports = {
  createUserSchema,
  listUsersQuerySchema,
  updateStatusSchema,
  updatePermissionsSchema,
  updateLoginMethodSchema,
  updateRoleSchema,
  adminResetPasswordSchema,
  validateObjectIdParam,
};
