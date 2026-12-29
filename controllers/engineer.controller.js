const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const workloadService = require('../services/workload.service');

const listEngineers = asyncHandler(async (req, res) => {
  const engineers = await workloadService.listEngineers({ query: req.query });
  return sendSuccess(res, {
    message: 'Engineers fetched successfully',
    data: { engineers },
  });
});

const upsertProfile = asyncHandler(async (req, res) => {
  const profile = await workloadService.upsertEngineerProfile(req.params.id, req.body);
  return sendSuccess(res, {
    message: 'Engineer profile saved',
    data: { profile },
  });
});

const getWorkload = asyncHandler(async (req, res) => {
  const workload = await workloadService.getEngineerWorkload(req.params.id);
  return sendSuccess(res, {
    message: 'Engineer workload fetched successfully',
    data: { workload },
  });
});

const getCalendar = asyncHandler(async (req, res) => {
  const calendar = await workloadService.getEngineerCalendar(
    req.params.id,
    req.query.from,
    req.query.to
  );
  return sendSuccess(res, {
    message: 'Engineer calendar fetched successfully',
    data: { calendar },
  });
});

module.exports = {
  listEngineers,
  upsertProfile,
  getWorkload,
  getCalendar,
};
