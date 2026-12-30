const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const widgetService = require('../services/widget.service');

const getAttendanceWidget = asyncHandler(async (req, res) => {
  const { payload, etag } = await widgetService.getAttendanceWidget(req.user.id);
  res.setHeader('ETag', etag);
  res.setHeader('Cache-Control', 'private, must-revalidate');

  if (req.headers['if-none-match'] && req.headers['if-none-match'] === etag) {
    return res.status(304).end();
  }

  return sendSuccess(res, { message: 'Attendance widget summary fetched', data: payload });
});

module.exports = { getAttendanceWidget };
