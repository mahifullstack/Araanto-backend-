const express = require('express');
const authenticate = require('../middlewares/authenticate');
const { authorize } = require('../middlewares/authorize');
const validate = require('../middlewares/validate');
const { authLoginLimiter, otpRequestLimiter } = require('../middlewares/rateLimiters');
const { ROLES } = require('../config/constants');
const { otpRequestSchema, otpVerifySchema } = require('../utils/validations/auth.validation');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const customerService = require('../services/customer.service');

const router = express.Router();

router.use(authenticate, authorize(ROLES.CUSTOMER));

router.post(
  '/request-otp',
  otpRequestLimiter,
  validate(otpRequestSchema),
  asyncHandler(async (req, res) => {
    const result = await customerService.requestMyMobileChangeOtp({
      userId: req.user.id,
      mobile: req.body.mobile,
    });
    return sendSuccess(res, {
      message: result.message,
      data: { mobile: result.mobile },
    });
  })
);

router.post(
  '/verify',
  authLoginLimiter,
  validate(otpVerifySchema),
  asyncHandler(async (req, res) => {
    const profile = await customerService.verifyMyMobileChangeOtp({
      userId: req.user.id,
      mobile: req.body.mobile,
      otp: req.body.otp,
    });
    return sendSuccess(res, {
      message: 'Mobile number updated successfully',
      data: { profile },
    });
  })
);

module.exports = router;
