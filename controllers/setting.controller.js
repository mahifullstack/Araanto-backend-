const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const settingService = require('../services/setting.service');

const getGoogleReviewUrl = asyncHandler(async (_req, res) => {
  const url = await settingService.getGoogleReviewUrl();
  return sendSuccess(res, {
    message: 'Google Review URL fetched',
    data: { url },
  });
});

const setGoogleReviewUrl = asyncHandler(async (req, res) => {
  const result = await settingService.setGoogleReviewUrl({
    url: req.body.url,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    message: 'Google Review URL updated',
    data: result,
  });
});

module.exports = {
  getGoogleReviewUrl,
  setGoogleReviewUrl,
};
