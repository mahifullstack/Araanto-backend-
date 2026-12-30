const { IST_OFFSET_MS } = require('../../utils/dates');

function formatIstDateTime(date = new Date()) {
  const ist = new Date(new Date(date).getTime() + IST_OFFSET_MS);
  const dd = String(ist.getUTCDate()).padStart(2, '0');
  const mm = String(ist.getUTCMonth() + 1).padStart(2, '0');
  const yyyy = ist.getUTCFullYear();
  let hh = ist.getUTCHours();
  const min = String(ist.getUTCMinutes()).padStart(2, '0');
  const ampm = hh >= 12 ? 'PM' : 'AM';
  hh = hh % 12 || 12;
  return `${dd}-${mm}-${yyyy} ${String(hh).padStart(2, '0')}:${min} ${ampm} IST`;
}

/**
 * Lock-screen safe templates: no address, mobile, or payment amount on push/lock-screen text.
 */
function renderTemplate(eventKey, data = {}) {
  const num = data.number || data.complaintNo || data.invoiceNo || data.challanNo || '';
  switch (eventKey) {
    case 'TICKET_CREATED':
      return {
        title: 'Complaint Registered',
        message: `Your complaint ${num} is registered.`,
        lockScreenBody: `Complaint ${num} registered.`,
      };
    case 'TICKET_ASSIGNED':
      return {
        title: 'Engineer Assigned',
        message: `Engineer ${data.engineerName || 'our team member'} has been assigned to complaint ${num}.`,
        lockScreenBody: `Engineer assigned to ${num}.`,
      };
    case 'TICKET_UPDATED':
      return {
        title: 'Ticket Updated',
        message: `Your complaint ${num} status is now ${data.status || 'updated'}.`,
        lockScreenBody: `Complaint ${num} has an update.`,
      };
    case 'TICKET_RESOLVED':
      return {
        title: 'Service Completed',
        message: `Your complaint ${num} was resolved on ${formatIstDateTime(data.resolvedAt)}.`,
        lockScreenBody: `Complaint ${num} resolved.`,
      };
    case 'TICKET_CLOSED':
      return {
        title: 'Complaint Closed',
        message: `Your complaint ${num} was closed on ${formatIstDateTime(data.closedAt)}.`,
        lockScreenBody: `Complaint ${num} closed.`,
      };
    case 'INVOICE_SHARED':
      return {
        title: 'Invoice Available',
        message: `Your invoice ${num} is now available in the app.`,
        lockScreenBody: `New invoice available.`,
      };
    case 'CHALLAN_SHARED':
      return {
        title: 'Challan Available',
        message: `Delivery challan ${num} is now available in the app.`,
        lockScreenBody: `New challan available.`,
      };
    case 'PAYMENT_UPDATED':
      return {
        title: 'Payment Update',
        message: `Your payment status is now ${data.status || 'updated'}${num ? ` (${num})` : ''}.`,
        lockScreenBody: `Payment status updated.`,
      };
    case 'REVIEW_LINK':
      return {
        title: 'Share Your Feedback',
        message: `Thank you for choosing Araanto for ${num}. You may share an honest review on Google: ${data.reviewUrl || ''}`.trim(),
        lockScreenBody: `Thank you for choosing Araanto.`,
      };
    default:
      return {
        title: 'Araanto Update',
        message: data.message || 'You have a new update in your Araanto account.',
        lockScreenBody: 'You have a new update.',
      };
  }
}

module.exports = { formatIstDateTime, renderTemplate };
