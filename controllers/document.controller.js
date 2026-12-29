const fs = require('fs');
const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const documentService = require('../services/document.service');

const createDocuments = asyncHandler(async (req, res) => {
  const documents = await documentService.createDocuments({
    actor: req.user,
    body: req.body || {},
    files: req.files || [],
  });
  return sendSuccess(res, {
    statusCode: 201,
    message: 'Document(s) uploaded successfully',
    data: { documents },
  });
});

const listDocuments = asyncHandler(async (req, res) => {
  const result = await documentService.listStaffDocuments({ actor: req.user, query: req.query });
  return sendSuccess(res, {
    message: 'Documents fetched',
    data: { documents: result.documents },
    meta: result.meta,
  });
});

const getDocumentById = asyncHandler(async (req, res) => {
  const document = await documentService.getStaffDocumentById({ actor: req.user, id: req.params.id });
  return sendSuccess(res, { message: 'Document fetched', data: { document } });
});

const updateDocument = asyncHandler(async (req, res) => {
  const document = await documentService.updateDocument({
    actor: req.user,
    id: req.params.id,
    payload: req.body,
  });
  return sendSuccess(res, { message: 'Document updated', data: { document } });
});

const setVisibility = asyncHandler(async (req, res) => {
  const document = await documentService.setVisibility({
    actor: req.user,
    id: req.params.id,
    visibleToCustomer: req.body.visibleToCustomer,
  });
  return sendSuccess(res, { message: 'Document visibility updated', data: { document } });
});

const replaceFile = asyncHandler(async (req, res) => {
  if (!req.file) throw new AppError('File is required', 422, ERROR_CODES.VALIDATION_ERROR);
  const document = await documentService.replaceFile({
    actor: req.user,
    id: req.params.id,
    file: req.file,
    reason: req.body?.reason,
  });
  return sendSuccess(res, { message: 'Document file replaced', data: { document } });
});

const archiveDocument = asyncHandler(async (req, res) => {
  const document = await documentService.archiveDocument({
    actor: req.user,
    id: req.params.id,
    reason: req.body.reason,
  });
  return sendSuccess(res, { message: 'Document archived', data: { document } });
});

const restoreDocument = asyncHandler(async (req, res) => {
  const document = await documentService.restoreDocument({
    actor: req.user,
    id: req.params.id,
  });
  return sendSuccess(res, { message: 'Document restored', data: { document } });
});

const getSignedUrl = asyncHandler(async (req, res) => {
  const result = await documentService.getStaffSignedUrl({
    actor: req.user,
    id: req.params.id,
    version: req.query.version || 'current',
  });
  return sendSuccess(res, { message: 'Signed URL generated', data: result });
});

const streamDocument = asyncHandler(async (req, res) => {
  const { fullPath, mimeType, sizeBytes, originalName, inline } = await documentService.streamDocument({
    id: req.params.id,
    version: req.query.version || 'current',
    aud: req.query.aud || 'staff',
    exp: req.query.exp,
    sig: req.query.sig,
  });
  const encodedName = encodeURIComponent(originalName);
  const disp = inline ? 'inline' : 'attachment';
  res.setHeader('Content-Type', mimeType);
  res.setHeader('Content-Length', String(sizeBytes));
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Cache-Control', 'private, no-store');
  res.setHeader('Content-Disposition', `${disp}; filename*=UTF-8''${encodedName}`);
  fs.createReadStream(fullPath).pipe(res);
});

module.exports = {
  createDocuments,
  listDocuments,
  getDocumentById,
  updateDocument,
  setVisibility,
  replaceFile,
  archiveDocument,
  restoreDocument,
  getSignedUrl,
  streamDocument,
};
