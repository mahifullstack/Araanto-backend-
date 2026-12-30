const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const kraTemplateService = require('../services/kraTemplate.service');

const listTemplates = asyncHandler(async (req, res) => {
  const items = await kraTemplateService.listTemplates(req.query);
  return sendSuccess(res, { message: 'KRA templates fetched', data: { items } });
});

const createTemplate = asyncHandler(async (req, res) => {
  const template = await kraTemplateService.createTemplate({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'KRA template created',
    data: { template },
  });
});

const updateTemplate = asyncHandler(async (req, res) => {
  const template = await kraTemplateService.updateTemplate({
    id: req.params.id,
    body: req.body,
  });
  return sendSuccess(res, { message: 'KRA template updated', data: { template } });
});

const assignTemplate = asyncHandler(async (req, res) => {
  const assignment = await kraTemplateService.assignTemplate({
    body: req.body,
    actorId: req.user.id,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'KRA template assigned',
    data: { assignment },
  });
});

const listAssignments = asyncHandler(async (req, res) => {
  const items = await kraTemplateService.listAssignments(req.query);
  return sendSuccess(res, { message: 'KRA assignments fetched', data: { items } });
});

module.exports = {
  listTemplates,
  createTemplate,
  updateTemplate,
  assignTemplate,
  listAssignments,
};
