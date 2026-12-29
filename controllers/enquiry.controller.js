const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const tokenService = require('../services/token.service');
const enquiryService = require('../services/enquiry.service');

const submitEnquiry = asyncHandler(async (req, res) => {
  const clientType = tokenService.getClientType(req);
  const result = await enquiryService.submitPublicEnquiry({
    payload: req.body,
    actor: req.user || null,
    clientType,
  });

  return sendSuccess(res, {
    statusCode: 201,
    message: 'Enquiry submitted successfully',
    data: { enquiryNo: result.enquiryNo },
  });
});

const listEnquiries = asyncHandler(async (req, res) => {
  const result = await enquiryService.listEnquiries({
    actor: req.user,
    query: req.query,
  });

  return sendSuccess(res, {
    message: 'Enquiries fetched successfully',
    data: { enquiries: result.enquiries },
    meta: result.meta,
  });
});

const getEnquiryById = asyncHandler(async (req, res) => {
  const enquiry = await enquiryService.getEnquiryById({
    actor: req.user,
    id: req.params.id,
  });

  return sendSuccess(res, {
    message: 'Enquiry fetched successfully',
    data: { enquiry },
  });
});

const assignEnquiry = asyncHandler(async (req, res) => {
  const enquiry = await enquiryService.assignEnquiry({
    actor: req.user,
    id: req.params.id,
    assignedTo: req.body.assignedTo,
  });

  return sendSuccess(res, {
    message: 'Enquiry assigned successfully',
    data: { enquiry },
  });
});

const updateStatus = asyncHandler(async (req, res) => {
  const enquiry = await enquiryService.updateEnquiryStatus({
    actor: req.user,
    id: req.params.id,
    status: req.body.status,
    note: req.body.note,
  });

  return sendSuccess(res, {
    message: 'Enquiry status updated successfully',
    data: { enquiry },
  });
});

module.exports = {
  submitEnquiry,
  listEnquiries,
  getEnquiryById,
  assignEnquiry,
  updateStatus,
};
