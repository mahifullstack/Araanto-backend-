const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const documentService = require('../services/document.service');

const listMyDocuments = asyncHandler(async (req, res) => {
  const result = await documentService.listMyDocuments({
    customerId: req.user.id,
    query: req.query,
  });
  return sendSuccess(res, {
    message: 'Documents fetched',
    data: { documents: result.documents },
    meta: result.meta,
  });
});

const getMyDocumentById = asyncHandler(async (req, res) => {
  const document = await documentService.getMyDocumentById({
    customerId: req.user.id,
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Document fetched', data: { document } });
});

const getMyDocumentUrl = asyncHandler(async (req, res) => {
  const result = await documentService.getCustomerSignedUrl({
    customerId: req.user.id,
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Signed URL generated', data: result });
});

module.exports = {
  listMyDocuments,
  getMyDocumentById,
  getMyDocumentUrl,
};
