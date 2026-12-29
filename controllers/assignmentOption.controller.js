const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const assignmentOptionService = require('../services/assignmentOption.service');

const listOptions = asyncHandler(async (_req, res) => {
  const options = await assignmentOptionService.listOptions();
  return sendSuccess(res, {
    message: 'Assignment options fetched successfully',
    data: { options },
  });
});

const createOption = asyncHandler(async (req, res) => {
  const option = await assignmentOptionService.createOption(req.body);
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Assignment option created',
    data: { option },
  });
});

const updateOption = asyncHandler(async (req, res) => {
  const option = await assignmentOptionService.updateOption(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Assignment option updated',
    data: { option },
  });
});

module.exports = {
  listOptions,
  createOption,
  updateOption,
};
