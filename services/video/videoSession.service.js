const { env } = require('../../config/env');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { getIstDayBounds } = require('../../utils/dates');
const { generateVideoCallNo } = require('../../utils/sequence');
const User = require('../../models/User');
const { CustomerProfile } = require('../../models/CustomerProfile');
const { VideoSession } = require('../../models/VideoSession');
const { getProvider } = require('./providers');

let Notification = null;
try {
  Notification = require('../../models/Notification');
} catch {
  Notification = null;
}

let slotsCache = { at: 0, data: null };
const SLOTS_CACHE_MS = 60 * 1000;
const JOIN_URL_ALLOWED_STATUSES = new Set(['READY', 'SCHEDULED', 'CONNECTED']);
const CANCELLABLE_STATUSES = new Set(['READY', 'SCHEDULED', 'UNCONFIRMED']);

function assertEnabled() {
  if (!env.VIDEO_CALL_ENABLED) {
    throw new AppError('Video call feature is disabled', 403, ERROR_CODES.FEATURE_DISABLED);
  }
}

async function getCustomerContact(customerId, overrides = {}) {
  const [user, profile] = await Promise.all([
    User.findById(customerId).select('name mobile email').lean(),
    CustomerProfile.findOne({ userId: customerId }).select('email address.pincode').lean(),
  ]);
  if (!user) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  const email = overrides.email || profile?.email || user.email || '';
  const pinCode = overrides.pinCode || profile?.address?.pincode || '';
  const missing = [];
  if (!email) missing.push('email');
  if (!pinCode) missing.push('pinCode');
  return { name: user.name, mobile: user.mobile, email, pinCode, missing };
}

function serializeSession(session, includeJoinUrl = true) {
  const obj = typeof session.toObject === 'function' ? session.toObject() : { ...session };
  const canShowJoin = includeJoinUrl && JOIN_URL_ALLOWED_STATUSES.has(obj.status);
  return {
    id: String(obj._id),
    number: obj.number,
    customerId: String(obj.customerId),
    purpose: obj.purpose,
    mode: obj.mode,
    productId: obj.productId || null,
    complaintId: obj.complaintId || null,
    note: obj.note || '',
    status: obj.status,
    scheduledAt: obj.scheduledAt || null,
    joinUrl: canShowJoin ? obj.provider?.joinUrl || null : null,
    providerCancelRequired:
      obj.status === 'CANCELLED' && obj.mode === 'SCHEDULED' && !obj.providerCancelConfirmed,
    providerCancelMessage:
      obj.status === 'CANCELLED' && obj.mode === 'SCHEDULED' && !obj.providerCancelConfirmed
        ? 'cancel in Popin dashboard also'
        : null,
    providerCancelConfirmed: Boolean(obj.providerCancelConfirmed),
    call: obj.call || {},
    rating: obj.rating ?? null,
    ratingComment: obj.ratingComment || '',
    history: obj.history || [],
    createdAt: obj.createdAt,
  };
}

async function assertDailyLimit(customerId) {
  const { startOfDay, endOfDay } = getIstDayBounds(new Date());
  const count = await VideoSession.countDocuments({
    customerId,
    createdAt: { $gte: startOfDay, $lte: endOfDay },
  });
  if (count >= env.VIDEO_DAILY_LIMIT_PER_CUSTOMER) {
    throw new AppError(
      'Daily video call limit reached',
      429,
      ERROR_CODES.VIDEO_LIMIT_REACHED
    );
  }
}

function parseSlotToUtc(dateStr, slotStr) {
  const m = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(String(slotStr).trim());
  if (!m) throw new AppError('Invalid slot time format', 422, ERROR_CODES.VALIDATION_ERROR);
  let hour = Number(m[1]);
  const min = Number(m[2]);
  const ampm = m[3].toUpperCase();
  if (ampm === 'PM' && hour !== 12) hour += 12;
  if (ampm === 'AM' && hour === 12) hour = 0;
  const iso = `${dateStr}T${String(hour).padStart(2, '0')}:${String(min).padStart(2, '0')}:00+05:30`;
  return new Date(iso);
}

async function getConfig(customerId) {
  const contact = await getCustomerContact(customerId);
  return {
    enabled: Boolean(env.VIDEO_CALL_ENABLED),
    missingContactFields: contact.missing,
  };
}

async function getSlots() {
  assertEnabled();
  if (slotsCache.data && Date.now() - slotsCache.at < SLOTS_CACHE_MS) {
    return slotsCache.data;
  }
  const data = await getProvider().getSlots();
  slotsCache = { at: Date.now(), data };
  return data;
}

async function createInstantSession({ customerId, body, actorId, idempotencyKey }) {
  assertEnabled();
  if (idempotencyKey) {
    const existing = await VideoSession.findOne({ createdBy: actorId, idempotencyKey }).select('+provider.joinUrl');
    if (existing) return serializeSession(existing);
  }

  const open = await VideoSession.findOne({ openKey: String(customerId) }).select('+provider.joinUrl');
  if (open) return serializeSession(open);

  const contact = await getCustomerContact(customerId, body);
  if (contact.missing.length > 0) {
    throw new AppError(
      `Missing required contact details: ${contact.missing.join(', ')}`,
      422,
      ERROR_CODES.CONTACT_DETAILS_REQUIRED,
      { missing: contact.missing }
    );
  }

  await assertDailyLimit(customerId);
  const number = await generateVideoCallNo();

  let session;
  try {
    session = await VideoSession.create({
      number,
      customerId,
      purpose: body.purpose,
      mode: 'INSTANT',
      productId: body.productId || null,
      complaintId: body.complaintId || null,
      note: body.note || '',
      status: 'PENDING',
      mobile: contact.mobile,
      openKey: String(customerId),
      idempotencyKey: idempotencyKey || null,
      createdBy: actorId,
      history: [{ status: 'PENDING', source: 'USER', at: new Date() }],
    });
  } catch (err) {
    if (err && err.code === 11000) {
      const existing = await VideoSession.findOne({ openKey: String(customerId) }).select('+provider.joinUrl');
      if (existing) return serializeSession(existing);
    }
    throw err;
  }

  try {
    const captured = await getProvider().capture({
      name: contact.name,
      mobile: contact.mobile,
      email: contact.email,
      group: env.POPIN_GROUP,
      pinCode: contact.pinCode,
    });
    session.provider.customerId = captured.customerId;
    session.provider.joinUrl = captured.joinUrl;
    session.status = 'READY';
    session.history.push({ status: 'READY', source: 'USER', at: new Date() });
    await session.save();
    return serializeSession(session);
  } catch (err) {
    session.status = 'FAILED';
    session.openKey = undefined;
    session.history.push({ status: 'FAILED', source: 'USER', at: new Date(), note: 'capture_failed' });
    await session.save();
    throw err;
  }
}

async function createScheduledSession({ customerId, body, actorId, idempotencyKey }) {
  assertEnabled();
  if (idempotencyKey) {
    const existing = await VideoSession.findOne({ createdBy: actorId, idempotencyKey }).select('+provider.joinUrl');
    if (existing) return serializeSession(existing);
  }

  const contact = await getCustomerContact(customerId, body);
  if (contact.missing.length > 0) {
    throw new AppError(
      `Missing required contact details: ${contact.missing.join(', ')}`,
      422,
      ERROR_CODES.CONTACT_DETAILS_REQUIRED,
      { missing: contact.missing }
    );
  }

  const slotsData = await getSlots();
  const dayEntry = (slotsData.days || []).find((d) => d.date === body.date);
  if (!dayEntry || !(dayEntry.slots || []).includes(body.slot)) {
    throw new AppError('Selected slot is no longer available', 409, ERROR_CODES.SLOT_NOT_AVAILABLE);
  }

  const scheduledAt = parseSlotToUtc(body.date, body.slot);
  if (scheduledAt.getTime() <= Date.now()) {
    throw new AppError('Selected slot must be in the future', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  await assertDailyLimit(customerId);
  const number = await generateVideoCallNo();

  const session = await VideoSession.create({
    number,
    customerId,
    purpose: body.purpose,
    mode: 'SCHEDULED',
    productId: body.productId || null,
    complaintId: body.complaintId || null,
    note: body.note || '',
    status: 'PENDING',
    mobile: contact.mobile,
    scheduledAt,
    idempotencyKey: idempotencyKey || null,
    createdBy: actorId,
    history: [{ status: 'PENDING', source: 'USER', at: new Date() }],
  });

  try {
    const captured = await getProvider().capture({
      name: contact.name,
      mobile: contact.mobile,
      email: contact.email,
      group: env.POPIN_GROUP,
      pinCode: contact.pinCode,
    });
    session.provider.customerId = captured.customerId;
    session.provider.joinUrl = captured.joinUrl;

    try {
      await getProvider().schedule({ customerId: captured.customerId, at: scheduledAt });
      session.status = 'SCHEDULED';
      session.history.push({ status: 'SCHEDULED', source: 'USER', at: new Date() });
    } catch (schedErr) {
      if (schedErr?.code === ERROR_CODES.SLOT_NOT_AVAILABLE) {
        session.status = 'FAILED';
        session.history.push({ status: 'FAILED', source: 'USER', at: new Date(), note: 'schedule_rejected' });
        await session.save();
        throw schedErr;
      }
      session.status = 'UNCONFIRMED';
      session.history.push({ status: 'UNCONFIRMED', source: 'USER', at: new Date(), note: 'schedule_timeout' });
    }
    await session.save();
    return serializeSession(session);
  } catch (err) {
    if (session.status === 'PENDING') {
      session.status = 'FAILED';
      session.history.push({ status: 'FAILED', source: 'USER', at: new Date(), note: 'capture_failed' });
      await session.save();
    }
    throw err;
  }
}

async function createInviteSession({ body, actorId, idempotencyKey }) {
  assertEnabled();
  if (idempotencyKey) {
    const existing = await VideoSession.findOne({ createdBy: actorId, idempotencyKey }).select('+provider.joinUrl');
    if (existing) return serializeSession(existing);
  }

  const contact = await getCustomerContact(body.customerId, body);
  if (contact.missing.length > 0) {
    throw new AppError(
      `Missing required contact details: ${contact.missing.join(', ')}`,
      422,
      ERROR_CODES.CONTACT_DETAILS_REQUIRED,
      { missing: contact.missing }
    );
  }

  const number = await generateVideoCallNo();
  const captured = await getProvider().capture({
    name: contact.name,
    mobile: contact.mobile,
    email: contact.email,
    group: env.POPIN_GROUP,
    pinCode: contact.pinCode,
  });

  const session = await VideoSession.create({
    number,
    customerId: body.customerId,
    purpose: body.purpose,
    mode: 'INVITE',
    productId: body.productId || null,
    complaintId: body.complaintId || null,
    note: body.note || '',
    status: 'READY',
    mobile: contact.mobile,
    provider: { customerId: captured.customerId, joinUrl: captured.joinUrl },
    idempotencyKey: idempotencyKey || null,
    createdBy: actorId,
    history: [{ status: 'READY', source: 'USER', at: new Date() }],
  });

  // Notify customer in-app WITHOUT putting joinUrl in the message text
  if (Notification) {
    await Notification.create({
      userId: body.customerId,
      type: 'VIDEO_INVITE',
      title: 'Video Call Invitation',
      message: `Araanto invited you to a ${body.purpose.toLowerCase()} video call (${number}). Open the app to join.`,
      dedupeKey: `vc-invite:${session._id}`,
    }).catch(() => {});
  }

  return serializeSession(session);
}

async function listMySessions(customerId) {
  const items = await VideoSession.find({ customerId })
    .select('+provider.joinUrl')
    .sort({ createdAt: -1 })
    .limit(50)
    .lean();
  return items.map((s) => serializeSession(s));
}

async function getMySessionById(customerId, id) {
  const s = await VideoSession.findOne({ _id: id, customerId }).select('+provider.joinUrl').lean();
  if (!s) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);
  return serializeSession(s);
}

async function cancelSession({ id, customerId = null, reason = '', actorId }) {
  const filter = { _id: id };
  if (customerId) filter.customerId = customerId;
  const s = await VideoSession.findOne(filter).select('+provider.joinUrl');
  if (!s) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);
  if (!CANCELLABLE_STATUSES.has(s.status)) {
    throw new AppError(
      `Cannot cancel session in status ${s.status}`,
      409,
      ERROR_CODES.INVALID_STATUS_TRANSITION
    );
  }
  s.status = 'CANCELLED';
  s.openKey = undefined;
  s.history.push({ status: 'CANCELLED', source: 'USER', at: new Date(), note: reason || String(actorId) });
  await s.save();
  return serializeSession(s, false);
}

async function listStaffSessions(query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.status) filter.status = query.status;
  if (query.purpose) filter.purpose = query.purpose;
  if (query.customerId) filter.customerId = query.customerId;
  const [items, total] = await Promise.all([
    VideoSession.find(filter)
      .select('+provider.joinUrl')
      .populate('customerId', 'name mobile email')
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    VideoSession.countDocuments(filter),
  ]);
  return {
    items: items.map((s) => serializeSession(s)),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function getStaffSessionById(id) {
  const s = await VideoSession.findById(id)
    .select('+provider.joinUrl')
    .populate('customerId', 'name mobile email')
    .lean();
  if (!s) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);
  return serializeSession(s);
}

async function updateStatusByStaff({ id, status, reason }) {
  const s = await VideoSession.findById(id).select('+provider.joinUrl');
  if (!s) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);
  if (s.status === 'COMPLETED') {
    throw new AppError('Completed session cannot be moved backwards', 409, ERROR_CODES.INVALID_STATUS_TRANSITION);
  }
  s.status = status;
  if (['COMPLETED', 'CANCELLED', 'EXPIRED', 'FAILED', 'MISSED', 'ABANDONED'].includes(status)) {
    s.openKey = undefined;
  }
  s.history.push({ status, source: 'USER', at: new Date(), note: reason || '' });
  await s.save();
  return serializeSession(s);
}

async function confirmProviderCancel({ id, actorId }) {
  const s = await VideoSession.findByIdAndUpdate(
    id,
    {
      $set: {
        providerCancelConfirmed: true,
        providerCancelConfirmedAt: new Date(),
        providerCancelConfirmedBy: actorId,
      },
    },
    { new: true }
  );
  if (!s) throw new AppError('Video session not found', 404, ERROR_CODES.NOT_FOUND);
  return serializeSession(s, false);
}

async function expireStaleInstantSessions(now = new Date()) {
  const cutoff = new Date(now.getTime() - env.VIDEO_INSTANT_EXPIRY_HOURS * 60 * 60 * 1000);
  const res = await VideoSession.updateMany(
    { mode: { $in: ['INSTANT', 'INVITE'] }, status: 'READY', createdAt: { $lte: cutoff } },
    {
      $set: { status: 'EXPIRED' },
      $unset: { openKey: '' },
      $push: { history: { status: 'EXPIRED', source: 'JOB', at: now, note: 'expired_by_job' } },
    }
  );
  return res.modifiedCount || 0;
}

module.exports = {
  getConfig,
  getSlots,
  createInstantSession,
  createScheduledSession,
  createInviteSession,
  listMySessions,
  getMySessionById,
  cancelSession,
  listStaffSessions,
  getStaffSessionById,
  updateStatusByStaff,
  confirmProviderCancel,
  expireStaleInstantSessions,
};
