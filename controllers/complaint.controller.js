const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { cleanupTempFiles } = require('../middlewares/complaintUpload');
const complaintService = require('../services/complaint.service');

const createComplaint = asyncHandler(async (req, res) => {
  try {
    const complaint = await complaintService.createStaffComplaint({
      actor: req.user,
      body: req.body || {},
      filesByField: req.files || {},
      idempotencyKey: req.headers['idempotency-key'],
    });
    return sendSuccess(res, {
      statusCode: 201,
      message: 'Complaint created successfully',
      data: { complaint },
    });
  } finally {
    cleanupTempFiles(req.files);
  }
});

const listComplaints = asyncHandler(async (req, res) => {
  const result = await complaintService.listStaffComplaints({ query: req.query });
  return sendSuccess(res, {
    message: 'Complaints fetched successfully',
    data: { complaints: result.complaints },
    meta: result.meta,
  });
});

const getSummary = asyncHandler(async (_req, res) => {
  const summary = await complaintService.getComplaintsSummary();
  return sendSuccess(res, {
    message: 'Complaint summary fetched successfully',
    data: { summary },
  });
});

const getComplaintById = asyncHandler(async (req, res) => {
  const result = await complaintService.getStaffComplaintById(req.params.id);
  return sendSuccess(res, {
    message: 'Complaint fetched successfully',
    data: result,
  });
});

const reviewComplaint = asyncHandler(async (req, res) => {
  const complaint = await complaintService.reviewComplaint({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Complaint moved to review',
    data: { complaint },
  });
});

const updatePriority = asyncHandler(async (req, res) => {
  const complaint = await complaintService.updateComplaintPriority({
    actor: req.user,
    id: req.params.id,
    priority: req.body.priority,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Complaint priority updated',
    data: { complaint },
  });
});

const addNote = asyncHandler(async (req, res) => {
  const note = await complaintService.addInternalNote({
    actor: req.user,
    id: req.params.id,
    note: req.body.note,
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Internal note added',
    data: { note },
  });
});

const cancelComplaint = asyncHandler(async (req, res) => {
  const complaint = await complaintService.cancelStaffComplaint({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, {
    message: 'Complaint cancelled',
    data: { complaint },
  });
});

const updateComplaint = asyncHandler(async (req, res) => {
  const complaint = await complaintService.updateStaffComplaint({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, {
    message: 'Complaint updated successfully',
    data: { complaint },
  });
});

const deleteComplaint = asyncHandler(async (req, res) => {
  const result = await complaintService.deleteStaffComplaint({
    id: req.params.id,
  });
  return sendSuccess(res, {
    message: 'Complaint deleted successfully',
    data: result,
  });
});

module.exports = {
  createComplaint,
  updateComplaint,
  deleteComplaint,
  listComplaints,
  getSummary,
  getComplaintById,
  reviewComplaint,
  updatePriority,
  addNote,
  cancelComplaint,
};
