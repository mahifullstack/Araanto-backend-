const express = require('express');
const validate = require('../middlewares/validate');
const authenticate = require('../middlewares/authenticate');
const { authLoginLimiter, otpRequestLimiter } = require('../middlewares/rateLimiters');
const authController = require('../controllers/auth.controller');
const {
  loginSchema,
  otpRequestSchema,
  otpVerifySchema,
  customer2faVerifySchema,
  registerRequestOtpSchema,
  registerVerifySchema,
  forgotPasswordResetSchema,
  changePasswordSchema,
  refreshSchema,
} = require('../utils/validations/auth.validation');

const router = express.Router();

router.post('/login', authLoginLimiter, validate(loginSchema), authController.login);
router.post('/otp/request', otpRequestLimiter, validate(otpRequestSchema), authController.requestOtp);
router.post('/otp/verify', authLoginLimiter, validate(otpVerifySchema), authController.verifyOtp);
router.post(
  '/customer/verify-2fa',
  authLoginLimiter,
  validate(customer2faVerifySchema),
  authController.verifyCustomer2fa
);
router.post(
  '/register/request-otp',
  otpRequestLimiter,
  validate(registerRequestOtpSchema),
  authController.registerRequestOtp
);
router.post(
  '/register/verify',
  authLoginLimiter,
  validate(registerVerifySchema),
  authController.registerVerify
);
router.post(
  '/forgot-password/request-otp',
  otpRequestLimiter,
  validate(otpRequestSchema),
  authController.forgotPasswordRequestOtp
);
router.post(
  '/forgot-password/reset',
  authLoginLimiter,
  validate(forgotPasswordResetSchema),
  authController.forgotPasswordReset
);
router.post('/refresh', validate(refreshSchema), authController.refresh);

router.get('/me', authenticate, authController.getMe);
router.post('/logout', authenticate, authController.logout);
router.post('/logout-all', authenticate, authController.logoutAll);
router.post(
  '/change-password',
  authenticate,
  validate(changePasswordSchema),
  authController.changePassword
);

module.exports = router;
