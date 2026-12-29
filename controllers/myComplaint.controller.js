const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { cleanupTempFiles } = require('../middlewares/complaintUpload');
const complaintService = require('../services/complaint.service');
const ticketTimelineService = require('../services/ticketTimeline.service');

const createComplaint = asyncHandler(async (req, res) => {
  try {
    const complaint = await complaintService.createMyComplaint({
      actor: req.user,
      body: req.body || {},
      filesByField: req.files || {},
      idempotencyKey: req.headers['idempotency-key'],
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Complaint submitted successfully',
      data: { complaint },
    });
  } finally {
    cleanupTempFiles(req.files);
  }
});

const listComplaints = asyncHandler(async (req, res) => {
  const result = await complaintService.listMyComplaints({
    actor: req.user,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Complaints fetched successfully',
    data: { complaints: result.complaints },
    meta: result.meta,
  });
});

const getLocations = asyncHandler(async (req, res) => {
  const locations = await complaintService.getMyRecentLocations(req.user.id);
  return sendSuccess(res, {
    message: 'Recent complaint locations fetched successfully',
    data: { locations },
  });
});

const getComplaintById = asyncHandler(async (req, res) => {
  const complaint = await complaintService.getMyComplaintById({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Complaint fetched successfully',
    data: { complaint },
  });
});

const addAttachments = asyncHandler(async (req, res) => {
  try {
    const complaint = await complaintService.addMyAttachments({
      actor: req.user,
      id: req.params.id,
      filesByField: req.files || {},
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Attachments added successfully',
      data: { complaint },
    });
  } finally {
    cleanupTempFiles(req.files);
  }
});

const updateLocation = asyncHandler(async (req, res) => {
  const complaint = await complaintService.updateMyLocation({
    actor: req.user,
    id: req.params.id,
    locationPayload: req.body,
  });
  return sendSuccess(res, {
    message: 'Complaint location updated successfully',
    data: { complaint },
  });
});

const getComplaintTimeline = asyncHandler(async (req, res) => {
  const result = await ticketTimelineService.getTicketTimeline({
    complaintId: req.params.id,
    actor: req.user,
    audience: 'CUSTOMER',
  });
  return sendSuccess(res, {
    message: 'Complaint timeline fetched successfully',
    data: result,
  });
});

const cancelComplaint = asyncHandler(async (req, res) => {
  const complaint = await complaintService.cancelMyComplaint({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Complaint cancelled successfully',
    data: { complaint },
  });
});

module.exports = {
  createComplaint,
  listComplaints,
  getLocations,
  getComplaintById,
  getComplaintTimeline,
  addAttachments,
  updateLocation,
  cancelComplaint,
};
