const bcrypt = require('bcryptjs');
const { env } = require('../../config/env');
const { ERROR_CODES, ROLES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { generateApprovalNo } = require('../../utils/sequence');
const User = require('../../models/User');
const { ApprovalRequest } = require('../../models/ApprovalRequest');
const Notification = require('../../models/Notification');
const { getTarget } = require('./registry');

async function createRequest({ body, actorId }) {
  const target = getTarget(body.targetType);
  if (!target) {
    throw new AppError(`Target type ${body.targetType} is not allowed`, 422, ERROR_CODES.TARGET_NOT_ALLOWED);
  }
  if (!target.allowedActions.includes(body.action)) {
    throw new AppError(
      `Action ${body.action} is not allowed for ${target.type}`,
      422,
      ERROR_CODES.TARGET_NOT_ALLOWED
    );
  }

  await target.canRequest(body.targetId, actorId);
  const snapshot = (await target.getSnapshot(body.targetId)) || { label: '', reference: '' };
  const openKey = `${target.type}:${body.targetId}`;
  const number = await generateApprovalNo();
  const expiresAt = new Date(Date.now() + env.APPROVAL_EXPIRY_DAYS * 24 * 60 * 60 * 1000);

  let doc;
  try {
    doc = await ApprovalRequest.create({
      number,
      targetType: target.type,
      targetId: body.targetId,
      targetSnapshot: snapshot,
      action: body.action,
      reason: body.reason,
      referenceNote: body.referenceNote || '',
      status: 'PENDING',
      openKey,
      requestedBy: actorId,
      expiresAt,
      history: [{ status: 'PENDING', by: actorId, at: new Date(), note: body.reason }],
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'An approval request is already open for this target',
        409,
        ERROR_CODES.APPROVAL_ALREADY_OPEN
      );
    }
    throw err;
  }

  // Notify all active Super Admins
  const superAdmins = await User.find({ role: ROLES.SUPER_ADMIN, status: 'ACTIVE' }).select('_id').lean();
  for (const sa of superAdmins) {
    await Notification.create({
      userId: sa._id,
      type: 'APPROVAL_REQUESTED',
      title: `Approval Request ${number}`,
      message: `${body.action} requested for ${snapshot.label}`,
      dedupeKey: `apr-new:${doc._id}:${sa._id}`,
    }).catch(() => {});
  }

  return doc;
}

async function listRequests({ query = {}, actorId, actorRole }) {
  const filter = {};
  if (actorRole !== ROLES.SUPER_ADMIN) filter.requestedBy = actorId;
  if (query.status) filter.status = query.status;
  if (query.targetType) filter.targetType = String(query.targetType).toUpperCase();
  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = new Date(query.from);
    if (query.to) filter.createdAt.$lte = new Date(query.to);
  }
  return ApprovalRequest.find(filter)
    .populate('requestedBy', 'name role')
    .populate('decidedBy', 'name role')
    .sort({ createdAt: -1 })
    .limit(100)
    .lean();
}

async function getRequestById({ id, actorId, actorRole }) {
  const doc = await ApprovalRequest.findById(id)
    .populate('requestedBy', 'name role')
    .populate('decidedBy', 'name role')
    .lean();
  if (!doc) throw new AppError('Approval request not found', 404, ERROR_CODES.NOT_FOUND);
  if (actorRole !== ROLES.SUPER_ADMIN && String(doc.requestedBy?._id || doc.requestedBy) !== String(actorId)) {
    throw new AppError('Forbidden', 403, ERROR_CODES.FORBIDDEN);
  }
  return doc;
}

async function cancelRequest({ id, actorId }) {
  const doc = await ApprovalRequest.findOneAndUpdate(
    { _id: id, requestedBy: actorId, status: 'PENDING' },
    {
      $set: { status: 'CANCELLED', decidedAt: new Date() },
      $unset: { openKey: '' },
      $push: { history: { status: 'CANCELLED', by: actorId, at: new Date(), note: 'Cancelled by requester' } },
    },
    { new: true }
  );
  if (!doc) throw new AppError('Pending approval request not found', 409, ERROR_CODES.INVALID_STATUS_TRANSITION);
  return doc;
}

async function approveAndExecute({ id, password, remarks = '', actorId, actorRole }) {
  if (actorRole !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only SUPER_ADMIN can approve requests', 403, ERROR_CODES.FORBIDDEN);
  }

  // Re-verify Super Admin password
  const sa = await User.findById(actorId).select('+passwordHash').lean();
  if (!sa || !sa.passwordHash) {
    throw new AppError('Password verification unavailable', 403, ERROR_CODES.PASSWORD_INCORRECT);
  }
  const ok = await bcrypt.compare(String(password || ''), sa.passwordHash);
  if (!ok) {
    throw new AppError('Incorrect password', 403, ERROR_CODES.PASSWORD_INCORRECT);
  }

  // Atomic claim on status PENDING -> EXECUTING (prevents double-click race)
  const now = new Date();
  const doc = await ApprovalRequest.findOneAndUpdate(
    { _id: id, status: 'PENDING' },
    {
      $set: { status: 'EXECUTING', decidedBy: actorId, decidedAt: now, remarks },
      $push: { history: { status: 'EXECUTING', by: actorId, at: now, note: remarks || 'Approved' } },
    },
    { new: true }
  );
  if (!doc) {
    throw new AppError('Approval request is not pending or already decided', 409, ERROR_CODES.INVALID_STATUS_TRANSITION);
  }

  try {
    const target = getTarget(doc.targetType);
    if (!target) throw new Error('Unknown target handler');
    await target.execute(doc.targetId, doc.action, actorId);

    doc.status = 'EXECUTED';
    doc.executedAt = new Date();
    doc.openKey = undefined;
    doc.failureReason = null;
    doc.history.push({ status: 'EXECUTED', by: actorId, at: new Date(), note: 'Executed successfully' });
    await doc.save();
  } catch (err) {
    doc.status = 'FAILED';
    doc.failureReason = String(err?.message || 'EXECUTION_ERROR').slice(0, 500);
    doc.history.push({ status: 'FAILED', by: actorId, at: new Date(), note: doc.failureReason });
    await doc.save();
  }

  await Notification.create({
    userId: doc.requestedBy,
    type: 'APPROVAL_DECIDED',
    title: `Approval ${doc.number}: ${doc.status}`,
    message: `Your request ${doc.number} (${doc.targetSnapshot?.label || ''}) is ${doc.status}.`,
    dedupeKey: `apr-dec:${doc._id}:${doc.status}`,
  }).catch(() => {});

  return doc;
}

async function rejectRequest({ id, remarks, actorId, actorRole }) {
  if (actorRole !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only SUPER_ADMIN can reject requests', 403, ERROR_CODES.FORBIDDEN);
  }
  const now = new Date();
  const doc = await ApprovalRequest.findOneAndUpdate(
    { _id: id, status: 'PENDING' },
    {
      $set: { status: 'REJECTED', decidedBy: actorId, decidedAt: now, remarks },
      $unset: { openKey: '' },
      $push: { history: { status: 'REJECTED', by: actorId, at: now, note: remarks } },
    },
    { new: true }
  );
  if (!doc) {
    throw new AppError('Approval request is not pending or already decided', 409, ERROR_CODES.INVALID_STATUS_TRANSITION);
  }

  await Notification.create({
    userId: doc.requestedBy,
    type: 'APPROVAL_DECIDED',
    title: `Approval ${doc.number}: REJECTED`,
    message: `Your request ${doc.number} was rejected: ${remarks}`,
    dedupeKey: `apr-dec:${doc._id}:REJECTED`,
  }).catch(() => {});

  return doc;
}

async function retryExecution({ id, actorId, actorRole }) {
  if (actorRole !== ROLES.SUPER_ADMIN) {
    throw new AppError('Only SUPER_ADMIN can retry failed approvals', 403, ERROR_CODES.FORBIDDEN);
  }
  const stuckBefore = new Date(Date.now() - 10 * 60 * 1000);
  const doc = await ApprovalRequest.findOneAndUpdate(
    {
      _id: id,
      $or: [
        { status: 'FAILED' },
        { status: 'EXECUTING', updatedAt: { $lte: stuckBefore } },
      ],
    },
    {
      $set: { status: 'EXECUTING' },
      $push: { history: { status: 'EXECUTING', by: actorId, at: new Date(), note: 'Retry execution' } },
    },
    { new: true }
  );
  if (!doc) {
    throw new AppError('Approval request cannot be retried', 409, ERROR_CODES.INVALID_STATUS_TRANSITION);
  }

  try {
    const target = getTarget(doc.targetType);
    await target.execute(doc.targetId, doc.action, actorId);
    doc.status = 'EXECUTED';
    doc.executedAt = new Date();
    doc.openKey = undefined;
    doc.failureReason = null;
    doc.history.push({ status: 'EXECUTED', by: actorId, at: new Date(), note: 'Retry succeeded' });
  } catch (err) {
    doc.status = 'FAILED';
    doc.failureReason = String(err?.message || 'RETRY_ERROR').slice(0, 500);
    doc.history.push({ status: 'FAILED', by: actorId, at: new Date(), note: doc.failureReason });
  }
  await doc.save();
  return doc;
}

module.exports = {
  createRequest,
  listRequests,
  getRequestById,
  cancelRequest,
  approveAndExecute,
  rejectRequest,
  retryExecution,
};
