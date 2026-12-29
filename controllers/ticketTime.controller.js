const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const ticketTimeService = require('../services/ticketTime.service');
const ticketTimelineService = require('../services/ticketTimeline.service');

const getAgingTickets = asyncHandler(async (req, res) => {
  const result = await ticketTimeService.getAgingTickets({ query: req.query });
  return sendSuccess(res, {
    message: 'Aging tickets fetched successfully',
    data: { tickets: result.tickets },
    meta: result.meta,
  });
});

const getAgingSummary = asyncHandler(async (req, res) => {
  const summary = await ticketTimeService.getAgingSummary({ query: req.query });
  return sendSuccess(res, {
    message: 'Aging summary fetched successfully',
    data: { summary },
  });
});

const getAdminTimeline = asyncHandler(async (req, res) => {
  const result = await ticketTimelineService.getTicketTimeline({
    complaintId: req.params.id,
    actor: req.user,
    audience: 'ADMIN',
  });
  return sendSuccess(res, {
    message: 'Ticket timeline fetched successfully',
    data: result,
  });
});

module.exports = {
  getAgingTickets,
  getAgingSummary,
  getAdminTimeline,
};
