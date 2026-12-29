const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const FileType = require('file-type');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { getFinancialYear } = require('../utils/financialYear');
const { getNextSequence } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const { getIstDayBounds } = require('../utils/dates');
const User = require('../models/User');
const { Challan, CHALLAN_STATUS } = require('../models/Challan');
const { Dispatch, DISPATCH_STATUS } = require('../models/Dispatch');
const {
  computeChallanDispatchSummary,
  validateDispatchItemsAgainstChallan,
} = require('./dispatchQuantity.service');

const DISPATCH_PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'dispatches');
const ALLOWED_PROOF_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);
const MAX_LEDGER_RETRIES = 3;

async function generateDispatchNo(date = new Date()) {
  const fy = getFinancialYear(date);
  const seq = await getNextSequence(`dispatch:${fy}`);
  return `${env.DISPATCH_PREFIX}-${fy}-${String(seq).padStart(4, '0')}`;
}

async function validateDeliveryPerson(deliveryPersonId, mode) {
  if (!deliveryPersonId) return;
  const user = await User.findById(deliveryPersonId).select('role status name').lean();
  if (!user || user.status !== USER_STATUS.ACTIVE) {
    throw new AppError('Delivery person must be an active user', 409, ERROR_CODES.ENGINEER_NOT_AVAILABLE);
  }
  if (mode === 'ENGINEER' && user.role !== ROLES.ENGINEER) {
    throw new AppError('deliveryPersonId must be an active ENGINEER', 422, ERROR_CODES.VALIDATION_ERROR);
  }
  if (![ROLES.ENGINEER, ROLES.SALES].includes(user.role)) {
    throw new AppError('deliveryPersonId must be ENGINEER or SALES', 422, ERROR_CODES.VALIDATION_ERROR);
  }
}

function buildSignedProofUrl(dispatchId, fileId) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const payload = `dispatch:${dispatchId}:${fileId}:${exp}`;
  const sig = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  return {
    url: `${env.PUBLIC_BASE_URL}/api/v1/dispatches/files/${dispatchId}/${fileId}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyProofSignature(dispatchId, fileId, exp, sig) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError('Signed URL expired or invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const payload = `dispatch:${dispatchId}:${fileId}:${expNum}`;
  const expected = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Signed URL signature invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

async function getChallanDispatchSummary(challanId) {
  const challan = await Challan.findById(challanId).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  return computeChallanDispatchSummary(challan);
}

async function createDispatch({ actor, payload, idempotencyKey }) {
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;

  if (normalizedKey) {
    const existing = await Dispatch.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
    if (existing) return { dispatch: existing, warnings: [] };
  }

  const challan = await Challan.findById(payload.challanId).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (challan.status !== CHALLAN_STATUS.ISSUED) {
    throw new AppError(
      `Cannot plan dispatch for a challan in ${challan.status} status`,
      409,
      ERROR_CODES.CHALLAN_NOT_ISSUED
    );
  }

  const customer = await User.findById(challan.customerId).select('status').lean();
  if (!customer || customer.status !== USER_STATUS.ACTIVE) {
    throw new AppError('Cannot create dispatch for a deactivated customer', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  await validateDeliveryPerson(payload.deliveryPersonId, payload.mode);

  const { normalizedItems, warnings } = validateDispatchItemsAgainstChallan(challan, payload.items, {
    strict: false,
  });

  const dispatchNo = await generateDispatchNo(new Date());
  try {
    const dispatch = await Dispatch.create({
      dispatchNo,
      challanId: challan._id,
      challanNo: challan.challanNo || '',
      customerId: challan.customerId,
      deliveryAddress: payload.deliveryAddress || challan.deliveryAddress || {},
      items: normalizedItems,
      mode: payload.mode,
      courierName: payload.courierName || '',
      trackingNo: payload.trackingNo || '',
      vehicleNo: payload.vehicleNo || '',
      driverName: payload.driverName || '',
      driverMobile: payload.driverMobile || '',
      deliveryPersonId: payload.deliveryPersonId || null,
      plannedDate: payload.plannedDate ? new Date(payload.plannedDate) : null,
      expectedDeliveryDate: payload.expectedDeliveryDate ? new Date(payload.expectedDeliveryDate) : null,
      remarks: payload.remarks || '',
      status: DISPATCH_STATUS.PLANNED,
      idempotencyKey: normalizedKey,
      createdBy: actor.id,
      updatedBy: actor.id,
      history: [{ action: 'PLANNED', by: actor.id, at: new Date(), note: 'Dispatch planned' }],
    });
    return { dispatch, warnings };
  } catch (err) {
    if (err.code === 11000 && normalizedKey) {
      const dup = await Dispatch.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
      if (dup) return { dispatch: dup, warnings: [] };
    }
    throw err;
  }
}

async function listDispatches({ query }) {
  const filter = {};
  if (query.customerId) filter.customerId = query.customerId;
  if (query.challanId) filter.challanId = query.challanId;
  if (query.status) filter.status = query.status;
  if (query.mode) filter.mode = query.mode;

  if (query.from || query.to) {
    filter.createdAt = {};
    if (query.from) filter.createdAt.$gte = getIstDayBounds(new Date(`${query.from}T12:00:00+05:30`)).startOfDay;
    if (query.to) filter.createdAt.$lte = getIstDayBounds(new Date(`${query.to}T12:00:00+05:30`)).endOfDay;
  }

  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    const matchedCustomers = await User.find({
      role: ROLES.CUSTOMER,
      $or: [{ name: re }, { mobile: re }],
    })
      .select('_id')
      .lean();
    const custIds = matchedCustomers.map((u) => u._id);
    filter.$or = [
      { dispatchNo: re },
      { challanNo: re },
      { trackingNo: re },
      ...(custIds.length ? [{ customerId: { $in: custIds } }] : []),
    ];
  }

  const sort = query.sort === 'createdAt' ? { createdAt: 1, _id: 1 } : { createdAt: -1, _id: -1 };
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Dispatch.find(filter).sort(sort).skip(skip).limit(limit),
    Dispatch.countDocuments(filter),
  ]);

  return {
    dispatches: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getDispatchById(id) {
  const doc = await Dispatch.findById(id);
  if (!doc) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

async function updateDispatch({ actor, id, payload }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (dispatch.status !== DISPATCH_STATUS.PLANNED) {
    throw new AppError('Only PLANNED dispatches can be edited', 409, ERROR_CODES.DISPATCH_LOCKED);
  }

  const setPatch = { updatedBy: actor.id };
  const nextMode = payload.mode || dispatch.mode;
  if (payload.deliveryPersonId !== undefined) {
    await validateDeliveryPerson(payload.deliveryPersonId, nextMode);
    setPatch.deliveryPersonId = payload.deliveryPersonId;
  }
  if (payload.items !== undefined) {
    const challan = await Challan.findById(dispatch.challanId).lean();
    const { normalizedItems } = validateDispatchItemsAgainstChallan(challan, payload.items, {
      strict: false,
    });
    setPatch.items = normalizedItems;
  }

  for (const field of [
    'mode',
    'deliveryAddress',
    'courierName',
    'trackingNo',
    'vehicleNo',
    'driverName',
    'driverMobile',
    'remarks',
  ]) {
    if (payload[field] !== undefined) setPatch[field] = payload[field];
  }
  if (payload.plannedDate !== undefined) setPatch.plannedDate = new Date(payload.plannedDate);
  if (payload.expectedDeliveryDate !== undefined) {
    setPatch.expectedDeliveryDate = new Date(payload.expectedDeliveryDate);
  }

  const updated = await Dispatch.findOneAndUpdate(
    { _id: dispatch._id, status: DISPATCH_STATUS.PLANNED },
    {
      $set: setPatch,
      $push: { history: { action: 'UPDATED', by: actor.id, at: new Date(), note: 'Planned dispatch updated' } },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Dispatch is no longer PLANNED', 409, ERROR_CODES.DISPATCH_LOCKED);
  return updated;
}

/**
 * Transitions PLANNED -> DISPATCHED using optimistic locking on Challan.dispatchVersion
 * with up to 3 retries and idempotency against double reservation.
 */
async function executeDispatch({ actor, id }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (dispatch.status === DISPATCH_STATUS.DISPATCHED) {
    return dispatch; // idempotent repeat
  }
  if (dispatch.status !== DISPATCH_STATUS.PLANNED) {
    throw new AppError(
      `Cannot dispatch in ${dispatch.status} status`,
      409,
      ERROR_CODES.DISPATCH_LOCKED
    );
  }

  const now = new Date();
  let reserved = false;

  for (let attempt = 0; attempt < MAX_LEDGER_RETRIES; attempt += 1) {
    const challan = await Challan.findById(dispatch.challanId).lean();
    if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
    if (challan.status !== CHALLAN_STATUS.ISSUED) {
      throw new AppError('Challan is not ISSUED', 409, ERROR_CODES.CHALLAN_NOT_ISSUED);
    }

    // Check if ledger already has this dispatchId (recovery from earlier partial step)
    const alreadyInLedger = (challan.dispatchLedger || []).some(
      (e) => e.dispatchId.toString() === dispatch._id.toString()
    );
    if (alreadyInLedger) {
      reserved = true;
      break;
    }

    validateDispatchItemsAgainstChallan(challan, dispatch.items, { strict: true });

    const ledgerEntry = {
      dispatchId: dispatch._id,
      items: dispatch.items.map((i) => ({
        challanItemId: i.challanItemId,
        quantity: i.quantity,
        serialNumbers: i.serialNumbers || [],
      })),
      at: now,
    };

    const updatedChallan = await Challan.findOneAndUpdate(
      {
        _id: challan._id,
        status: CHALLAN_STATUS.ISSUED,
        dispatchVersion: challan.dispatchVersion || 0,
        'dispatchLedger.dispatchId': { $ne: dispatch._id },
      },
      {
        $push: { dispatchLedger: ledgerEntry },
        $inc: { dispatchVersion: 1 },
      },
      { new: true }
    );

    if (updatedChallan) {
      reserved = true;
      break;
    }
  }

  if (!reserved) {
    throw new AppError(
      'Concurrent dispatch conflict detected. Please retry.',
      409,
      ERROR_CODES.QUANTITY_EXCEEDS_PENDING
    );
  }

  const updated = await Dispatch.findOneAndUpdate(
    { _id: dispatch._id, status: DISPATCH_STATUS.PLANNED },
    {
      $set: {
        status: DISPATCH_STATUS.DISPATCHED,
        dispatchedAt: now,
        updatedBy: actor.id,
      },
      $push: { history: { action: 'DISPATCHED', by: actor.id, at: now, note: 'Dispatched' } },
    },
    { new: true }
  );

  return updated || Dispatch.findById(dispatch._id);
}

async function markDelivered({ actor, id, receivedByName, receivedByMobile = '' }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (dispatch.status !== DISPATCH_STATUS.DISPATCHED) {
    throw new AppError(
      `Only DISPATCHED records can be marked DELIVERED (current: ${dispatch.status})`,
      409,
      ERROR_CODES.DISPATCH_LOCKED
    );
  }

  const now = new Date();
  const updated = await Dispatch.findOneAndUpdate(
    { _id: dispatch._id, status: DISPATCH_STATUS.DISPATCHED },
    {
      $set: {
        status: DISPATCH_STATUS.DELIVERED,
        deliveredAt: now,
        receivedByName,
        receivedByMobile,
        updatedBy: actor.id,
      },
      $push: {
        history: {
          action: 'DELIVERED',
          by: actor.id,
          at: now,
          note: `Received by ${receivedByName}`,
        },
      },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Dispatch status changed concurrently', 409, ERROR_CODES.DISPATCH_LOCKED);
  return updated;
}

async function markReturned({ actor, id, reason }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (dispatch.status === DISPATCH_STATUS.RETURNED) return dispatch;
  if (dispatch.status !== DISPATCH_STATUS.DISPATCHED) {
    throw new AppError(
      `Only DISPATCHED records can be marked RETURNED (current: ${dispatch.status})`,
      409,
      ERROR_CODES.DISPATCH_LOCKED
    );
  }

  // Atomically remove ledger entry so returned quantities become pending again
  await Challan.updateOne(
    { _id: dispatch.challanId, 'dispatchLedger.dispatchId': dispatch._id },
    {
      $pull: { dispatchLedger: { dispatchId: dispatch._id } },
      $inc: { dispatchVersion: 1 },
    }
  );

  const now = new Date();
  const updated = await Dispatch.findOneAndUpdate(
    { _id: dispatch._id, status: DISPATCH_STATUS.DISPATCHED },
    {
      $set: {
        status: DISPATCH_STATUS.RETURNED,
        returnedAt: now,
        returnReason: reason,
        updatedBy: actor.id,
      },
      $push: { history: { action: 'RETURNED', by: actor.id, at: now, note: reason } },
    },
    { new: true }
  );
  return updated || Dispatch.findById(dispatch._id);
}

async function cancelDispatch({ actor, id, reason }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (dispatch.status !== DISPATCH_STATUS.PLANNED) {
    throw new AppError(
      `Only PLANNED dispatches can be cancelled (current: ${dispatch.status})`,
      409,
      ERROR_CODES.DISPATCH_LOCKED
    );
  }

  const now = new Date();
  const updated = await Dispatch.findOneAndUpdate(
    { _id: dispatch._id, status: DISPATCH_STATUS.PLANNED },
    {
      $set: {
        status: DISPATCH_STATUS.CANCELLED,
        cancelReason: reason,
        updatedBy: actor.id,
      },
      $push: { history: { action: 'CANCELLED', by: actor.id, at: now, note: reason } },
    },
    { new: true }
  );
  if (!updated) throw new AppError('Dispatch status changed concurrently', 409, ERROR_CODES.DISPATCH_LOCKED);
  return updated;
}

async function uploadProofFile({ actor, id, file }) {
  const dispatch = await Dispatch.findById(id);
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  if (![DISPATCH_STATUS.DISPATCHED, DISPATCH_STATUS.DELIVERED].includes(dispatch.status)) {
    throw new AppError(
      'Delivery proof can only be uploaded while DISPATCHED or DELIVERED',
      409,
      ERROR_CODES.DISPATCH_LOCKED
    );
  }

  const detected = await FileType.fromBuffer(file.buffer);
  if (!detected || !ALLOWED_PROOF_MIMES.has(detected.mime)) {
    throw new AppError(
      'Unsupported file type. Allowed: JPEG, PNG, WEBP, PDF',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }

  await fsp.mkdir(DISPATCH_PRIVATE_ROOT, { recursive: true });
  const storageKey = `${crypto.randomUUID()}.${detected.ext}`;
  await fsp.writeFile(path.join(DISPATCH_PRIVATE_ROOT, storageKey), file.buffer);

  dispatch.files.push({
    storageKey,
    mimeType: detected.mime,
    sizeBytes: file.buffer.length,
    originalName: file.originalname || '',
    uploadedBy: actor.id,
    uploadedAt: new Date(),
  });
  dispatch.updatedBy = actor.id;
  await dispatch.save();

  const added = dispatch.files[dispatch.files.length - 1];
  return {
    id: added._id.toString(),
    mimeType: added.mimeType,
    sizeBytes: added.sizeBytes,
    originalName: added.originalName,
    uploadedAt: added.uploadedAt,
  };
}

async function getProofFileSignedUrl({ id, fileId }) {
  const dispatch = await Dispatch.findById(id).lean();
  if (!dispatch) throw new AppError('Dispatch not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (dispatch.files || []).find((x) => x._id.toString() === fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  return buildSignedProofUrl(id, fileId);
}

async function streamProofFile({ id, fileId, exp, sig }) {
  verifyProofSignature(id, fileId, exp, sig);
  const dispatch = await Dispatch.findById(id).lean();
  if (!dispatch) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (dispatch.files || []).find((x) => x._id.toString() === fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const fullPath = path.resolve(DISPATCH_PRIVATE_ROOT, f.storageKey);
  if (!fullPath.startsWith(DISPATCH_PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid file path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return { fullPath, mimeType: f.mimeType, sizeBytes: f.sizeBytes };
}

module.exports = {
  generateDispatchNo,
  getChallanDispatchSummary,
  createDispatch,
  listDispatches,
  getDispatchById,
  updateDispatch,
  executeDispatch,
  markDelivered,
  markReturned,
  cancelDispatch,
  uploadProofFile,
  getProofFileSignedUrl,
  streamProofFile,
};
