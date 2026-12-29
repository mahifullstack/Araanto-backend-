const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const salesActivityService = require('../services/salesActivity.service');

const createActivity = asyncHandler(async (req, res) => {
  const activity = await salesActivityService.createActivity({
    actor: req.user,
    payload: req.body,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Sales activity created successfully',
    data: { activity },
  });
});

const listActivities = asyncHandler(async (req, res) => {
  const result = await salesActivityService.listActivities({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Sales activities fetched successfully',
    data: { activities: result.activities },
    meta: result.meta,
  });
});

const listFollowUps = asyncHandler(async (req, res) => {
  const result = await salesActivityService.listFollowUps({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Follow-ups fetched successfully',
    data: { followUps: result.followUps },
    meta: result.meta,
  });
});

const updateActivity = asyncHandler(async (req, res) => {
  const activity = await salesActivityService.updateActivity({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Sales activity updated successfully',
    data: { activity },
  });
});

const markFollowUpDone = asyncHandler(async (req, res) => {
  const activity = await salesActivityService.markFollowUpDone({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Follow-up marked as done',
    data: { activity },
  });
});

const deleteActivity = asyncHandler(async (req, res) => {
  await salesActivityService.deleteActivity({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Sales activity deleted successfully',
    data: null,
  });
});

module.exports = {
  createActivity,
  listActivities,
  listFollowUps,
  updateActivity,
  markFollowUpDone,
  deleteActivity,
};
