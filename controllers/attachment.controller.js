const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const attachmentService = require('../services/attachment.service');

const getAttachmentUrl = asyncHandler(async (req, res) => {
  const signed = await attachmentService.getSignedAttachmentUrl({
    actor: req.user,
    complaintId: req.params.complaintId,
    attachmentId: req.params.attachmentId,
  });
  return sendSuccess(res, {
    message: 'Signed media URL generated',
    data: signed,
  });
});

const streamAttachment = asyncHandler(async (req, res) => {
  await attachmentService.streamSignedAttachment({
    complaintId: req.params.complaintId,
    attachmentId: req.params.attachmentId,
    exp: req.query.exp,
    sig: req.query.sig,
    rangeHeader: req.headers.range,
    res,
  });
});

module.exports = {
  getAttachmentUrl,
  streamAttachment,
};
