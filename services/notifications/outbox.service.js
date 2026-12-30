const { NotificationOutbox } = require('../../models/NotificationOutbox');

async function listDeliveries(query = {}) {
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.event) filter.eventKey = query.event;
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  return NotificationOutbox.find(filter).sort({ createdAt: -1 }).limit(100).lean();
}

async function retryDelivery(id) {
  return NotificationOutbox.findByIdAndUpdate(
    id,
    {
      $set: {
        status: 'PENDING',
        attempts: 0,
        nextAttemptAt: new Date(),
        lockedUntil: null,
        lastError: null,
      },
    },
    { new: true }
  );
}

module.exports = { listDeliveries, retryDelivery };
