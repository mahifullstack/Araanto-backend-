const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const assetService = require('../services/asset.service');
const assetHistoryService = require('../services/assetHistory.service');

const listMyAssets = asyncHandler(async (req, res) => {
  const assets = await assetService.listMyAssets(req.user.id);
  return sendSuccess(res, {
    message: 'Assets fetched successfully',
    data: { assets },
  });
});

const getMyAssetById = asyncHandler(async (req, res) => {
  const asset = await assetService.getMyAssetById(req.user.id, req.params.id);
  return sendSuccess(res, {
    message: 'Asset fetched successfully',
    data: { asset },
  });
});

const getMyAssetHistory = asyncHandler(async (req, res) => {
  await assetService.getMyAssetById(req.user.id, req.params.id);
  const history = await assetHistoryService.getAssetHistory({
    assetId: req.params.id,
    audience: 'CUSTOMER',
    section: req.query.section,
    page: req.query.page,
    limit: req.query.limit,
  });
  return sendSuccess(res, {
    message: 'Asset history fetched',
    data: history,
  });
});

const getMyAssetFileUrl = asyncHandler(async (req, res) => {
  await assetService.getMyAssetById(req.user.id, req.params.id);
  const result = await assetService.getAssetFileSignedUrl({
    id: req.params.id,
    fileId: req.params.fileId,
    requireVisibleToCustomer: true,
  });
  return sendSuccess(res, {
    message: 'Signed URL generated',
    data: result,
  });
});

module.exports = {
  listMyAssets,
  getMyAssetById,
  getMyAssetHistory,
  getMyAssetFileUrl,
};
