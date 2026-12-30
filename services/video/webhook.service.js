const crypto = require('crypto');
const { VideoSession } = require('../../models/VideoSession');
const { VideoWebhookEvent } = require('../../models/VideoWebhookEvent');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');

const OPEN_STATUSES = ['PENDING', 'READY', 'SCHEDULED', 'CONNECTED', 'UNCONFIRMED'];

function last10Digits(phone) {
  const digits = String(phone || '').replace(/\D/g, '');
  return digits.length >= 10 ? digits.slice(-10) : null;
}

async function applyEventToSession(session, event, payload, now) {
  if (!session) return false;

  if (event === 'popin_call_guest_connected') {
    if (session.status !== 'COMPLETED') {
      session.status = 'CONNECTED';
      session.call.connectedAt = session.call.connectedAt || now;
      session.history.push({ status: 'CONNECTED', source: 'WEBHOOK', at: now });
    }
  } else if (event === 'popin_call_successful') {
    session.status = 'COMPLETED';
    session.openKey = undefined;
    session.call.completedAt = now;
    if (payload.duration) session.call.durationRaw = String(payload.duration);
    if (payload.agent_name || payload.agent?.name) {
      session.call.agentName = payload.agent_name || payload.agent?.name;
    }
    if (payload.agent_email || payload.agent?.email) {
      session.call.agentEmail = payload.agent_email || payload.agent?.email;
    }
    session.history.push({ status: 'COMPLETED', source: 'WEBHOOK', at: now });
  } else if (event === 'popin_call_missed') {
    if (session.status !== 'COMPLETED') {
      session.status = 'MISSED';
      session.openKey = undefined;
      session.history.push({ status: 'MISSED', source: 'WEBHOOK', at: now });
    }
  } else if (event === 'popin_call_abandoned') {
    if (session.status !== 'COMPLETED') {
      session.status = 'ABANDONED';
      session.openKey = undefined;
      session.history.push({ status: 'ABANDONED', source: 'WEBHOOK', at: now });
    }
  } else if (event === 'popin_scheduled_created') {
    if (session.status === 'UNCONFIRMED') {
      session.status = 'SCHEDULED';
      session.history.push({ status: 'SCHEDULED', source: 'WEBHOOK', at: now });
    }
  } else if (event === 'popin_call_rated') {
    const r = Number(payload.rating);
    if (r >= 1 && r <= 5) session.rating = r;
    if (payload.comment) session.ratingComment = String(payload.comment).slice(0, 1000);
  }

  await session.save();
  return true;
}

async function processWebhook(rawBodyString, payload = {}, now = new Date()) {
  const bodyHash = crypto.createHash('sha256').update(rawBodyString).digest('hex');
  const existing = await VideoWebhookEvent.findOne({ bodyHash }).lean();
  if (existing) {
    return { duplicate: true, matched: Boolean(existing.matchedSessionId) };
  }

  const event = String(payload.event || 'unknown');
  const userId = payload.user_id ? String(payload.user_id) : null;
  const phoneLast10 = last10Digits(payload.phone || payload.mobile);

  let matchedSession = null;
  if (userId) {
    matchedSession = await VideoSession.findOne({
      $or: [{ 'provider.webhookUserId': userId }, { 'provider.customerId': userId }],
    });
  }
  if (!matchedSession && phoneLast10) {
    const candidates = await VideoSession.find({
      mobile: new RegExp(`${phoneLast10}$`),
      status: { $in: OPEN_STATUSES },
    }).limit(2);
    if (candidates.length === 1) {
      matchedSession = candidates[0];
    }
  }

  const savedEvent = await VideoWebhookEvent.create({
    bodyHash,
    event,
    userId,
    phoneLast10,
    payload: {
      event,
      user_id: userId,
      duration: payload.duration || null,
      rating: payload.rating || null,
      comment: payload.comment || null,
    },
    matchedSessionId: matchedSession?._id || null,
    receivedAt: now,
  });

  if (matchedSession) {
    await applyEventToSession(matchedSession, event, payload, now);
  }

  return { duplicate: false, matched: Boolean(matchedSession), eventId: String(savedEvent._id) };
}

async function listUnmatchedEvents() {
  return VideoWebhookEvent.find({ matchedSessionId: null }).sort({ receivedAt: -1 }).limit(100).lean();
}

async function linkWebhookEvent({ eventId, sessionId }) {
  const ev = await VideoWebhookEvent.findById(eventId);
  if (!ev) throw new AppError('Webhook event not found', 404, ERROR_CODES.NOT_FOUND);
  const session = await VideoSession.findById(sessionId);
  if (!session) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);

  ev.matchedSessionId = session._id;
  await ev.save();
  await applyEventToSession(session, ev.event, ev.payload || {}, ev.receivedAt || new Date());
  return { event: ev, sessionStatus: session.status };
}

module.exports = {
  processWebhook,
  listUnmatchedEvents,
  linkWebhookEvent,
};
