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
const { CustomerProfile } = require('../models/CustomerProfile');
const Sale = require('../models/Sale');
const { Complaint } = require('../models/Complaint');
const { Asset } = require('../models/Asset');
const { Challan, CHALLAN_STATUS } = require('../models/Challan');
const { Dispatch, DISPATCH_STATUS } = require('../models/Dispatch');
const { generateChallanPdfBuffer } = require('./challanPdf.service');
const { computeChallanDispatchSummary } = require('./dispatchQuantity.service');

const CHALLAN_PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'challans');
const ALLOWED_CHALLAN_MIMES = new Set(['application/pdf', 'image/jpeg', 'image/png', 'image/webp']);

async function generateChallanNo(financialYear) {
  const seq = await getNextSequence(`challan:${financialYear}`);
  return `${env.CHALLAN_PREFIX}-${financialYear}-${String(seq).padStart(4, '0')}`;
}

async function buildCustomerSnapshot(customerId) {
  const [user, profile] = await Promise.all([
    User.findOne({ _id: customerId, role: ROLES.CUSTOMER }).lean(),
    CustomerProfile.findOne({ userId: customerId }).lean(),
  ]);
  if (!user) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  if (user.status !== USER_STATUS.ACTIVE) {
    throw new AppError('Cannot create challan for a deactivated customer', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  return {
    customerCode: user.customerId || '',
    name: user.name || '',
    companyName: profile?.companyName || '',
    mobile: user.mobile || '',
    gstNumber: profile?.gstNumber || '',
  };
}

async function validateLinks(links, customerId) {
  if (!links) return;
  const custStr = customerId.toString();

  if (links.saleId) {
    const sale = await Sale.findById(links.saleId).select('customerId').lean();
    if (!sale) throw new AppError('Linked sale not found', 404, ERROR_CODES.NOT_FOUND);
    if (sale.customerId.toString() !== custStr) {
      throw new AppError('Linked sale belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    }
  }
  if (links.complaintId) {
    const comp = await Complaint.findById(links.complaintId).select('customerId').lean();
    if (!comp) throw new AppError('Linked complaint not found', 404, ERROR_CODES.NOT_FOUND);
    if (comp.customerId.toString() !== custStr) {
      throw new AppError('Linked complaint belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    }
  }
  if (links.assetId) {
    const asset = await Asset.findById(links.assetId).select('customerId').lean();
    if (!asset) throw new AppError('Linked asset not found', 404, ERROR_CODES.NOT_FOUND);
    if (asset.customerId.toString() !== custStr) {
      throw new AppError('Linked asset belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    }
  }
}

function formatCustomerChallan(doc) {
  const j = typeof doc.toJSON === 'function' ? doc.toJSON() : doc;
  return {
    id: j.id || j._id?.toString(),
    challanNo: j.challanNo,
    financialYear: j.financialYear,
    transactionType: j.transactionType,
    challanDate: j.challanDate,
    customerSnapshot: j.customerSnapshot,
    deliveryAddress: j.deliveryAddress,
    referenceNo: j.referenceNo || '',
    items: (j.items || []).map((i) => ({
      itemName: i.itemName,
      description: i.description || '',
      quantity: i.quantity,
      unit: i.unit,
      serialNumbers: i.serialNumbers || [],
    })),
    status: j.status,
    issuedAt: j.issuedAt,
  };
}

function buildSignedChallanFileUrl(challanId, fileId) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const payload = `challan:${challanId}:${fileId}:${exp}`;
  const sig = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  return {
    url: `${env.PUBLIC_BASE_URL}/api/v1/challans/files/${challanId}/${fileId}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyChallanFileSignature(challanId, fileId, exp, sig) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError('Signed URL expired or invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const payload = `challan:${challanId}:${fileId}:${expNum}`;
  const expected = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Signed URL signature invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

async function createDraft({ actor, payload, idempotencyKey }) {
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;

  if (normalizedKey) {
    const existing = await Challan.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
    if (existing) return existing;
  }

  const customerSnapshot = await buildCustomerSnapshot(payload.customerId);
  await validateLinks(payload.links, payload.customerId);

  const challanDate = new Date(payload.challanDate);
  const financialYear = getFinancialYear(challanDate);

  try {
    const challan = await Challan.create({
      financialYear,
      challanKind: 'OFFICE',
      transactionType: payload.transactionType,
      challanDate,
      customerId: payload.customerId,
      customerSnapshot,
      deliveryAddress: payload.deliveryAddress || {},
      links: payload.links || {},
      referenceNo: payload.referenceNo || '',
      items: payload.items,
      remarks: payload.remarks || '',
      status: CHALLAN_STATUS.DRAFT,
      idempotencyKey: normalizedKey,
      createdBy: actor.id,
      updatedBy: actor.id,
      history: [{ action: 'CREATED', by: actor.id, at: new Date(), note: 'Draft created' }],
    });
    return challan;
  } catch (err) {
    if (err.code === 11000 && normalizedKey) {
      const dup = await Challan.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
      if (dup) return dup;
    }
    throw err;
  }
}

async function listChallans({ query }) {
  const filter = {};
  if (query.customerId) filter.customerId = query.customerId;
  if (query.status) filter.status = query.status;
  if (query.transactionType) filter.transactionType = query.transactionType;

  if (query.from || query.to) {
    filter.challanDate = {};
    if (query.from) filter.challanDate.$gte = getIstDayBounds(new Date(`${query.from}T12:00:00+05:30`)).startOfDay;
    if (query.to) filter.challanDate.$lte = getIstDayBounds(new Date(`${query.to}T12:00:00+05:30`)).endOfDay;
  }

  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [
      { challanNo: re },
      { referenceNo: re },
      { 'customerSnapshot.name': re },
      { 'customerSnapshot.mobile': re },
    ];
  }

  const sort = query.sort === 'challanDate' ? { challanDate: 1, _id: 1 } : { challanDate: -1, _id: -1 };
  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Challan.find(filter).sort(sort).skip(skip).limit(limit),
    Challan.countDocuments(filter),
  ]);

  return {
    challans: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getChallanById(id) {
  const doc = await Challan.findById(id);
  if (!doc) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  const summary = computeChallanDispatchSummary(doc);
  return {
    ...doc.toJSON(),
    dispatchState: summary.dispatchState,
    dispatchSummary: summary,
  };
}

async function updateDraft({ actor, id, payload }) {
  const challan = await Challan.findById(id);
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (challan.status !== CHALLAN_STATUS.DRAFT) {
    throw new AppError('Only DRAFT challans can be edited', 409, ERROR_CODES.CHALLAN_LOCKED);
  }

  if (payload.links) {
    await validateLinks(payload.links, challan.customerId);
  }

  const setPatch = { updatedBy: actor.id };
  if (payload.transactionType !== undefined) setPatch.transactionType = payload.transactionType;
  if (payload.challanDate !== undefined) {
    const dt = new Date(payload.challanDate);
    setPatch.challanDate = dt;
    setPatch.financialYear = getFinancialYear(dt);
  }
  if (payload.deliveryAddress !== undefined) setPatch.deliveryAddress = payload.deliveryAddress;
  if (payload.links !== undefined) setPatch.links = payload.links;
  if (payload.referenceNo !== undefined) setPatch.referenceNo = payload.referenceNo;
  if (payload.items !== undefined) setPatch.items = payload.items;
  if (payload.remarks !== undefined) setPatch.remarks = payload.remarks;

  const updated = await Challan.findOneAndUpdate(
    { _id: challan._id, status: CHALLAN_STATUS.DRAFT },
    {
      $set: setPatch,
      $push: { history: { action: 'UPDATED', by: actor.id, at: new Date(), note: 'Draft updated' } },
    },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Challan is no longer in DRAFT status', 409, ERROR_CODES.CHALLAN_LOCKED);
  }
  return updated;
}

async function issueChallan({ actor, id }) {
  const existing = await Challan.findById(id);
  if (!existing) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (existing.status !== CHALLAN_STATUS.DRAFT) {
    throw new AppError(`Cannot issue challan in ${existing.status} status`, 409, ERROR_CODES.CHALLAN_LOCKED);
  }

  // First claim DRAFT atomically so two concurrent callers never consume two numbers
  const now = new Date();
  const claimed = await Challan.findOneAndUpdate(
    { _id: existing._id, status: CHALLAN_STATUS.DRAFT },
    {
      $set: {
        status: CHALLAN_STATUS.ISSUED,
        issuedBy: actor.id,
        issuedAt: now,
        updatedBy: actor.id,
      },
    },
    { new: true }
  );
  if (!claimed) {
    throw new AppError('Challan was already issued or cancelled', 409, ERROR_CODES.CHALLAN_LOCKED);
  }

  const challanNo = await generateChallanNo(claimed.financialYear);
  const customerSnapshot = await buildCustomerSnapshot(claimed.customerId).catch(
    () => claimed.customerSnapshot
  );

  const finalized = await Challan.findOneAndUpdate(
    { _id: claimed._id, status: CHALLAN_STATUS.ISSUED, challanNo: null },
    {
      $set: { challanNo, customerSnapshot },
      $push: {
        history: {
          action: 'ISSUED',
          by: actor.id,
          at: now,
          note: `Issued with number ${challanNo}`,
        },
      },
    },
    { new: true }
  );

  return finalized || Challan.findById(claimed._id);
}

async function cancelChallan({ actor, id, reason }) {
  const existing = await Challan.findById(id);
  if (!existing) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (existing.status === CHALLAN_STATUS.CANCELLED) {
    throw new AppError('Challan is already cancelled', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  if (
    (Array.isArray(existing.dispatchLedger) && existing.dispatchLedger.length > 0) ||
    (Array.isArray(existing.reconciliation?.ledger) && existing.reconciliation.ledger.length > 0)
  ) {
    throw new AppError(
      'Cannot cancel challan while active dispatches or reconciliation entries exist',
      409,
      ERROR_CODES.DISPATCH_EXISTS
    );
  }

  const fromStatus = existing.status;
  const now = new Date();
  // Atomic filter ensures no concurrent dispatch or reconciliation entry can slip in while cancelling
  const updated = await Challan.findOneAndUpdate(
    {
      _id: existing._id,
      status: fromStatus,
      dispatchLedger: { $size: 0 },
      'reconciliation.ledger': { $size: 0 },
    },
    {
      $set: {
        status: CHALLAN_STATUS.CANCELLED,
        releasedToCustomer: false, // cancellation removes release
        cancelledBy: actor.id,
        cancelledAt: now,
        cancelReason: reason,
        updatedBy: actor.id,
      },
      $push: {
        history: { action: 'CANCELLED', by: actor.id, at: now, note: reason },
      },
    },
    { new: true }
  );
  if (!updated) {
    const fresh = await Challan.findById(existing._id).select('dispatchLedger').lean();
    if (fresh && Array.isArray(fresh.dispatchLedger) && fresh.dispatchLedger.length > 0) {
      throw new AppError(
        'Cannot cancel challan while active dispatches exist',
        409,
        ERROR_CODES.DISPATCH_EXISTS
      );
    }
    throw new AppError('Challan status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  // Cancel any PLANNED dispatches for this challan
  await Dispatch.updateMany(
    { challanId: updated._id, status: DISPATCH_STATUS.PLANNED },
    {
      $set: {
        status: DISPATCH_STATUS.CANCELLED,
        cancelReason: `Challan cancelled: ${reason}`,
        updatedBy: actor.id,
      },
      $push: {
        history: { action: 'CANCELLED', by: actor.id, at: now, note: `Challan cancelled: ${reason}` },
      },
    }
  );

  return updated;
}

async function createReplacement({ actor, id }) {
  const original = await Challan.findById(id);
  if (!original) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (original.status !== CHALLAN_STATUS.CANCELLED) {
    throw new AppError('Replacement can only be created from a CANCELLED challan', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  if (original.replacedByChallanId) {
    throw new AppError('A replacement challan already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
  }

  const now = new Date();
  const fy = getFinancialYear(now);
  const replacement = await Challan.create({
    financialYear: fy,
    challanKind: original.challanKind,
    transactionType: original.transactionType,
    challanDate: now,
    customerId: original.customerId,
    customerSnapshot: original.customerSnapshot,
    deliveryAddress: original.deliveryAddress,
    links: original.links,
    referenceNo: original.referenceNo,
    items: original.items.map((i) => ({
      itemName: i.itemName,
      description: i.description,
      productId: i.productId,
      quantity: i.quantity,
      unit: i.unit,
      serialNumbers: i.serialNumbers,
      remarks: i.remarks,
    })),
    remarks: original.remarks,
    status: CHALLAN_STATUS.DRAFT,
    replacesChallanId: original._id,
    createdBy: actor.id,
    updatedBy: actor.id,
    history: [
      {
        action: 'REPLACEMENT_CREATED',
        by: actor.id,
        at: now,
        note: `Replacement for ${original.challanNo || original.id}`,
      },
    ],
  });

  await Challan.updateOne(
    { _id: original._id },
    { $set: { replacedByChallanId: replacement._id } }
  );

  return replacement;
}

async function setRelease({ actor, id, releasedToCustomer }) {
  const challan = await Challan.findById(id);
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  if (releasedToCustomer && challan.status !== CHALLAN_STATUS.ISSUED) {
    throw new AppError('Only ISSUED challans can be released to customer', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  const updated = await Challan.findOneAndUpdate(
    { _id: challan._id, ...(releasedToCustomer ? { status: CHALLAN_STATUS.ISSUED } : {}) },
    {
      $set: { releasedToCustomer, updatedBy: actor.id },
      $push: {
        history: {
          action: releasedToCustomer ? 'RELEASED' : 'UNRELEASED',
          by: actor.id,
          at: new Date(),
          note: '',
        },
      },
    },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Challan status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  return updated;
}

async function getChallanPdf(id, customerId = null) {
  const filter = { _id: id };
  if (customerId) {
    filter.customerId = customerId;
    filter.status = CHALLAN_STATUS.ISSUED;
    filter.releasedToCustomer = true;
  }
  const challan = await Challan.findOne(filter).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  const buffer = await generateChallanPdfBuffer(challan);
  return {
    filename: `${challan.challanNo || 'challan-draft'}.pdf`,
    buffer,
  };
}

async function uploadChallanFile({ actor, id, file, type = 'SIGNED_COPY' }) {
  const challan = await Challan.findById(id);
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);

  const detected = await FileType.fromBuffer(file.buffer);
  if (!detected || !ALLOWED_CHALLAN_MIMES.has(detected.mime)) {
    throw new AppError(
      'Unsupported file type. Allowed: PDF, JPEG, PNG, WEBP',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }

  await fsp.mkdir(CHALLAN_PRIVATE_ROOT, { recursive: true });
  const storageKey = `${crypto.randomUUID()}.${detected.ext}`;
  await fsp.writeFile(path.join(CHALLAN_PRIVATE_ROOT, storageKey), file.buffer);

  challan.files.push({
    type: type === 'SUPPORTING' ? 'SUPPORTING' : 'SIGNED_COPY',
    storageKey,
    mimeType: detected.mime,
    sizeBytes: file.buffer.length,
    originalName: file.originalname || '',
    uploadedBy: actor.id,
    uploadedAt: new Date(),
  });
  challan.updatedBy = actor.id;
  await challan.save();

  const added = challan.files[challan.files.length - 1];
  return {
    id: added._id.toString(),
    type: added.type,
    mimeType: added.mimeType,
    sizeBytes: added.sizeBytes,
    originalName: added.originalName,
    uploadedAt: added.uploadedAt,
  };
}

async function getChallanFileSignedUrl({ id, fileId }) {
  const challan = await Challan.findById(id).lean();
  if (!challan) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (challan.files || []).find((x) => x._id.toString() === fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  return buildSignedChallanFileUrl(id, fileId);
}

async function streamChallanFile({ id, fileId, exp, sig }) {
  verifyChallanFileSignature(id, fileId, exp, sig);
  const challan = await Challan.findById(id).lean();
  if (!challan) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (challan.files || []).find((x) => x._id.toString() === fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const fullPath = path.resolve(CHALLAN_PRIVATE_ROOT, f.storageKey);
  if (!fullPath.startsWith(CHALLAN_PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid file path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return { fullPath, mimeType: f.mimeType, sizeBytes: f.sizeBytes };
}

// --- Customer ---
async function listMyChallans(customerId) {
  const docs = await Challan.find({
    customerId,
    status: CHALLAN_STATUS.ISSUED,
    releasedToCustomer: true,
  })
    .sort({ challanDate: -1 })
    .lean();
  return docs.map(formatCustomerChallan);
}

async function getMyChallanById(customerId, id) {
  const doc = await Challan.findOne({
    _id: id,
    customerId,
    status: CHALLAN_STATUS.ISSUED,
    releasedToCustomer: true,
  }).lean();
  if (!doc) throw new AppError('Challan not found', 404, ERROR_CODES.NOT_FOUND);
  return formatCustomerChallan(doc);
}

module.exports = {
  generateChallanNo,
  createDraft,
  listChallans,
  getChallanById,
  updateDraft,
  issueChallan,
  cancelChallan,
  createReplacement,
  setRelease,
  getChallanPdf,
  uploadChallanFile,
  getChallanFileSignedUrl,
  streamChallanFile,
  listMyChallans,
  getMyChallanById,
};
