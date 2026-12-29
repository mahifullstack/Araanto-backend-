const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const assignmentService = require('../services/assignment.service');

const assignComplaint = asyncHandler(async (req, res) => {
  const result = await assignmentService.assignOrChangeComplaint({
    actor: req.user,
    complaintId: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Complaint assignment saved',
    data: {
      complaint: result.complaint,
      overlapWarnings: result.overlapWarnings,
    },
  });
});

const unassignComplaint = asyncHandler(async (req, res) => {
  const complaint = await assignmentService.unassignComplaint({
    actor: req.user,
    complaintId: req.params.id,
    reason: req.body.reason,
    assignmentVersion: req.body.assignmentVersion,
  });
  return sendSuccess(res, {
    message: 'Complaint unassigned',
    data: { complaint },
  });
});

const listAssignments = asyncHandler(async (req, res) => {
  const result = await assignmentService.listAssignments({ query: req.query });
  return sendSuccess(res, {
    message: 'Assignments fetched successfully',
    data: { assignments: result.assignments },
    meta: result.meta,
  });
});

const getAssignmentHistory = asyncHandler(async (req, res) => {
  const result = await assignmentService.getAssignmentHistory(req.params.id);
  return sendSuccess(res, {
    message: 'Assignment history fetched successfully',
    data: result,
  });
});

const listReassignmentRequests = asyncHandler(async (req, res) => {
  const requests = await assignmentService.listReassignmentRequests({
    status: req.query.status,
  });
  return sendSuccess(res, {
    message: 'Reassignment requests fetched successfully',
    data: { requests },
  });
});

const decideReassignmentRequest = asyncHandler(async (req, res) => {
  const request = await assignmentService.decideReassignmentRequest({
    actor: req.user,
    requestId: req.params.requestId,
    decision: req.body.decision,
    note: req.body.note,
  });
  return sendSuccess(res, {
    message: 'Reassignment request updated',
    data: { request },
  });
});

module.exports = {
  assignComplaint,
  unassignComplaint,
  listAssignments,
  getAssignmentHistory,
  listReassignmentRequests,
  decideReassignmentRequest,
};
