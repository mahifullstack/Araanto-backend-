const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const customerService = require('../services/customer.service');

const getMyProfile = asyncHandler(async (req, res) => {
  const profile = await customerService.getMyProfile(req.user.id);
  return sendSuccess(res, {
    message: 'Customer profile fetched successfully',
    data: { profile },
  });
});

const updateMyProfile = asyncHandler(async (req, res) => {
  const profile = await customerService.updateMyProfile({
    userId: req.user.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Customer profile updated successfully',
    data: { profile },
  });
});

module.exports = {
  getMyProfile,
  updateMyProfile,
};
