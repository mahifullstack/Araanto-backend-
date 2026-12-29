const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const authService = require('../services/auth.service');
const tokenService = require('../services/token.service');

const login = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await authService.loginWithPassword({
    identifier: req.body.identifier,
    password: req.body.password,
    clientType,
    userAgent: req.headers['user-agent'] || '',
    ip: req.ip || '',
  });

  if (clientType === 'web' && result.refreshToken) {
    tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
  }

  return sendSuccess(res, {
    message: result.data.otpRequired ? 'OTP verification required' : 'Login successful',
    data: result.data,
  });
});

const getMe = asyncHandler(async (req, res) => {
  return sendSuccess(res, {
    message: 'Current user profile',
    data: {
      user: req.user,
    },
  });
});

const refresh = asyncHandler(async (req, res) => {
  const rawRefreshToken =
    req.cookies?.[tokenService.REFRESH_COOKIE_NAME] || req.body?.refreshToken;

  try {
    const result = await authService.refreshSession({
      rawRefreshToken,
      userAgent: req.headers['user-agent'] || '',
      ip: req.ip || '',
    });

    if (result.clientType === 'web') {
      tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
    }

    return sendSuccess(res, {
      message: 'Token refreshed',
      data: result.data,
    });
  } catch (err) {
    tokenService.clearRefreshCookie(res);
    throw err;
  }
});

const logout = asyncHandler(async (req, res) => {
  await authService.logout({
    userId: req.user.id,
    sessionFamilyId: req.user.sessionFamilyId,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  tokenService.clearRefreshCookie(res);

  return sendSuccess(res, {
    message: 'Logged out successfully',
    data: null,
  });
});

const logoutAll = asyncHandler(async (req, res) => {
  await authService.logoutAll({
    userId: req.user.id,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  tokenService.clearRefreshCookie(res);

  return sendSuccess(res, {
    message: 'Logged out from all devices',
    data: null,
  });
});

const requestOtp = asyncHandler(async (req, res) => {
  const result = await authService.requestLoginOtp({ mobile: req.body.mobile });
  return sendSuccess(res, {
    message: result.message,
    data: null,
  });
});

const verifyOtp = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await authService.verifyLoginOtp({
    mobile: req.body.mobile,
    otp: req.body.otp,
    clientType,
    userAgent: req.headers['user-agent'] || '',
    ip: req.ip || '',
  });

  if (clientType === 'web') {
    tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
  }

  return sendSuccess(res, {
    message: 'Login successful',
    data: result.data,
  });
});

const registerRequestOtp = asyncHandler(async (req, res) => {
  const result = await authService.requestRegisterOtp({ mobile: req.body.mobile });
  return sendSuccess(res, {
    message: result.message,
    data: null,
  });
});

const registerVerify = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await authService.verifyRegister({
    mobile: req.body.mobile,
    email: req.body.email,
    otp: req.body.otp,
    name: req.body.name,
    password: req.body.password,
    clientType,
    userAgent: req.headers['user-agent'] || '',
    ip: req.ip || '',
  });

  if (clientType === 'web') {
    tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
  }

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Customer registered successfully',
    data: result.data,
  });
});

const verifyCustomer2fa = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await authService.verifyCustomer2fa({
    challengeToken: req.body.challengeToken,
    otp: req.body.otp,
    clientType,
    userAgent: req.headers['user-agent'] || '',
    ip: req.ip || '',
  });

  if (clientType === 'web') {
    tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
  }

  return sendSuccess(res, {
    message: 'Login successful',
    data: result.data,
  });
});

const changePassword = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await authService.changePassword({
    userId: req.user.id,
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
    clientType,
    userAgent: req.headers['user-agent'] || '',
    ip: req.ip || '',
  });

  if (clientType === 'web') {
    tokenService.setRefreshCookie(res, result.refreshToken, result.expiresAt);
  }

  return sendSuccess(res, {
    message: 'Password changed successfully',
    data: result.data,
  });
});

const forgotPasswordRequestOtp = asyncHandler(async (req, res) => {
  const result = await authService.requestForgotPasswordOtp({ mobile: req.body.mobile });
  return sendSuccess(res, {
    message: result.message,
    data: null,
  });
});

const forgotPasswordReset = asyncHandler(async (req, res) => {
  await authService.resetForgotPassword({
    mobile: req.body.mobile,
    otp: req.body.otp,
    newPassword: req.body.newPassword,
    ip: req.ip || '',
    userAgent: req.headers['user-agent'] || '',
  });

  return sendSuccess(res, {
    message: 'Password reset successfully',
    data: null,
  });
});

module.exports = {
  login,
  requestOtp,
  verifyOtp,
  registerRequestOtp,
  registerVerify,
  verifyCustomer2fa,
  changePassword,
  forgotPasswordRequestOtp,
  forgotPasswordReset,
  refresh,
  logout,
  logoutAll,
  getMe,
};
