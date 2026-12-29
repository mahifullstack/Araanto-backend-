const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const engineerJobService = require('../services/engineerJob.service');
const ticketTimelineService = require('../services/ticketTimeline.service');

const listJobs = asyncHandler(async (req, res) => {
  const result = await engineerJobService.listEngineerJobs({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Assigned jobs fetched successfully',
    data: { jobs: result.jobs },
    meta: result.meta,
  });
});

const getJobDetail = asyncHandler(async (req, res) => {
  const job = await engineerJobService.getEngineerJobDetail({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Job details fetched successfully',
    data: { job },
  });
});

const acceptJob = asyncHandler(async (req, res) => {
  const result = await engineerJobService.acceptJob({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: result.alreadyRecorded ? 'Job was already accepted' : 'Job accepted',
    data: result,
  });
});

const markVisited = asyncHandler(async (req, res) => {
  const result = await engineerJobService.markVisited({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: result.alreadyRecorded ? 'Arrival was already recorded' : 'Arrival recorded',
    data: result,
  });
});

const getJobTimeline = asyncHandler(async (req, res) => {
  const result = await ticketTimelineService.getTicketTimeline({
    complaintId: req.params.id,
    actor: req.user,
    audience: 'ENGINEER',
  });
  return sendSuccess(res, {
    message: 'Job timeline fetched successfully',
    data: result,
  });
});

const startJob = asyncHandler(async (req, res) => {
  const job = await engineerJobService.startJob({
    actor: req.user,
    complaintId: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Job started',
    data: { job },
  });
});

const addUpdate = asyncHandler(async (req, res) => {
  const updates = await engineerJobService.addJobUpdate({
    actor: req.user,
    complaintId: req.params.id,
    note: req.body.note,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Progress update added',
    data: { updates },
  });
});

const completeJob = asyncHandler(async (req, res) => {
  const job = await engineerJobService.completeJob({
    actor: req.user,
    complaintId: req.params.id,
    workSummary: req.body.workSummary,
    actualMinutes: req.body.actualMinutes,
  });
  return sendSuccess(res, {
    message: 'Job marked as completed',
    data: { job },
  });
});

const requestReassignment = asyncHandler(async (req, res) => {
  const reassignmentRequest = await engineerJobService.requestReassignment({
    actor: req.user,
    complaintId: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Reassignment request submitted',
    data: { reassignmentRequest },
  });
});

module.exports = {
  listJobs,
  getJobDetail,
  acceptJob,
  markVisited,
  getJobTimeline,
  startJob,
  addUpdate,
  completeJob,
  requestReassignment,
};
