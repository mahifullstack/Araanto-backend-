const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const sharp = require('sharp');
const FileType = require('file-type');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateRepairNo } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const { getIstDayBounds } = require('../utils/dates');
const User = require('../models/User');
const { Complaint } = require('../models/Complaint');
const { Asset } = require('../models/Asset');
const { RepairCategory } = require('../models/RepairCategory');
const { RepairLocation } = require('../models/RepairLocation');
const { Repair, REPAIR_STATUS } = require('../models/Repair');
const challanService = require('./challan.service');
const {
  CLOSED_OR_CANCELLED,
  hasRepairManage,
  isResponsibleForRepair,
} = require('./repairStatus.service');

const REPAIR_PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'repairs');
const ALLOWED_PHOTO_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const STAFF_ROLES = [ROLES.SUPER_ADMIN, ROLES.ADMIN, ROLES.ENGINEER, ROLES.SALES];

function formatCustomerRepair(r) {
  return {
    id: r._id ? r._id.toString() : r.id,
    repairNo: r.repairNo,
    itemName: r.itemName,
    serialNumber: r.serialNumber || '',
    status: r.status,
    repairDate: r.repairDate,
    expectedCompletionDate: r.expectedCompletionDate || null,
    deliveredAt: r.deliveredAt || null,
    locationType: r.currentLocation?.type || 'CUSTOMER_SITE',
  };
}

function buildSignedRepairPhotoUrl(repairId, photoId) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const payload = `repair:${repairId}:${photoId}:${exp}`;
  const sig = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  return {
    url: `${env.PUBLIC_BASE_URL}/api/v1/repairs/photos/${repairId}/${photoId}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyRepairPhotoSignature(repairId, photoId, exp, sig) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError('Signed URL expired or invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const payload = `repair:${repairId}:${photoId}:${expNum}`;
  const expected = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Signed URL signature invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

async function validateLocationInput(loc) {
  if (!loc) return { type: 'CUSTOMER_SITE', locationId: null, addressText: '' };
  if (['OFFICE', 'GODOWN', 'WORKSHOP'].includes(loc.type)) {
    if (!loc.locationId) {
      throw new AppError(
        `locationId is required for location type ${loc.type}`,
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    const rl = await RepairLocation.findOne({ _id: loc.locationId, isActive: true }).lean();
    if (!rl) {
      throw new AppError('Active RepairLocation not found', 404, ERROR_CODES.NOT_FOUND);
    }
    return { type: loc.type, locationId: rl._id, addressText: loc.addressText || rl.address || '' };
  }
  return { type: loc.type, locationId: loc.locationId || null, addressText: loc.addressText || '' };
}

// --- Masters ---
async function listCategories() {
  return RepairCategory.find().sort({ name: 1 });
}
async function createCategory(payload) {
  try {
    return await RepairCategory.create(payload);
  } catch (err) {
    if (err.code === 11000) throw new AppError('Repair category already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    throw err;
  }
}
async function updateCategory(id, payload) {
  const doc = await RepairCategory.findByIdAndUpdate(id, { $set: payload }, { new: true });
  if (!doc) throw new AppError('Repair category not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

async function listLocations() {
  return RepairLocation.find().sort({ name: 1 });
}
async function createLocation(payload) {
  try {
    return await RepairLocation.create(payload);
  } catch (err) {
    if (err.code === 11000) throw new AppError('Repair location already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    throw err;
  }
}
async function updateLocation(id, payload) {
  const doc = await RepairLocation.findByIdAndUpdate(id, { $set: payload }, { new: true });
  if (!doc) throw new AppError('Repair location not found', 404, ERROR_CODES.NOT_FOUND);
  return doc;
}

// --- Repairs CRUD ---
async function createRepair({ actor, payload, idempotencyKey }) {
  const normalizedKey =
    typeof idempotencyKey === 'string' && idempotencyKey.trim().length > 0
      ? idempotencyKey.trim()
      : null;
  if (normalizedKey) {
    const existing = await Repair.findOne({ createdBy: actor.id, idempotencyKey: normalizedKey });
    if (existing) return existing;
  }

  const category = await RepairCategory.findOne({ _id: payload.categoryId, isActive: true }).lean();
  if (!category) throw new AppError('Active repair category not found', 404, ERROR_CODES.NOT_FOUND);

  if (payload.subcategoryId) {
    const subOk = (category.subcategories || []).some(
      (s) => s._id.toString() === payload.subcategoryId && s.isActive
    );
    if (!subOk) {
      throw new AppError('Subcategory does not belong to category', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  const customerId = payload.source === 'INTERNAL' ? null : payload.customerId;
  if (customerId) {
    const cust = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER }).lean();
    if (!cust) throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.complaintId) {
    const c = await Complaint.findById(payload.complaintId).select('customerId').lean();
    if (!c) throw new AppError('Complaint not found', 404, ERROR_CODES.NOT_FOUND);
    if (customerId && c.customerId.toString() !== customerId) {
      throw new AppError('Complaint belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    }
  }
  if (payload.assetId) {
    const a = await Asset.findById(payload.assetId).select('customerId').lean();
    if (!a) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
    if (customerId && a.customerId.toString() !== customerId) {
      throw new AppError('Asset belongs to a different customer', 409, ERROR_CODES.LINK_CUSTOMER_MISMATCH);
    }
  }

  const currentLocation = await validateLocationInput(payload.currentLocation);
  const repairNo = await generateRepairNo();
  const now = new Date();

  const repair = await Repair.create({
    repairNo,
    source: payload.source,
    customerId,
    complaintId: payload.complaintId || null,
    assetId: payload.assetId || null,
    itemName: payload.itemName,
    serialNumber: payload.serialNumber || '',
    problemDescription: payload.problemDescription,
    repairDate: new Date(payload.repairDate),
    categoryId: category._id,
    subcategoryId: payload.subcategoryId || null,
    priority: payload.priority || 'NORMAL',
    currentLocation,
    status: REPAIR_STATUS.NEW,
    statusHistory: [{ from: null, to: REPAIR_STATUS.NEW, by: actor.id, note: 'Repair created', at: now }],
    expectedCompletionDate: payload.expectedCompletionDate ? new Date(payload.expectedCompletionDate) : null,
    lastProgressAt: now,
    idempotencyKey: normalizedKey,
    createdBy: actor.id,
    updatedBy: actor.id,
  });

  return repair;
}

async function listRepairs({ query, staffUserId = null }) {
  const filter = {};
  if (staffUserId) filter['responsible.userIds'] = staffUserId;
  if (query.status) filter.status = query.status;
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.locationId) filter['currentLocation.locationId'] = query.locationId;
  if (query.responsibleId && !staffUserId) filter['responsible.userIds'] = query.responsibleId;
  if (query.customerId) filter.customerId = query.customerId;
  if (query.from || query.to) {
    filter.repairDate = {};
    if (query.from) filter.repairDate.$gte = getIstDayBounds(new Date(`${query.from}T12:00:00+05:30`)).startOfDay;
    if (query.to) filter.repairDate.$lte = getIstDayBounds(new Date(`${query.to}T12:00:00+05:30`)).endOfDay;
  }
  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    filter.$or = [{ repairNo: re }, { itemName: re }, { serialNumber: re }];
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Repair.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Repair.countDocuments(filter),
  ]);

  return {
    repairs: docs.map((d) => ({
      ...d.toJSON(),
      itemNotReturned:
        d.status === REPAIR_STATUS.CANCELLED &&
        d.currentLocation?.type &&
        d.currentLocation.type !== 'CUSTOMER_SITE',
    })),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getRepairById({ id, actor, staffOnly = false }) {
  const doc = await Repair.findById(id);
  if (!doc) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (staffOnly && !isResponsibleForRepair(doc, actor.id)) {
    throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return {
    ...doc.toJSON(),
    itemNotReturned:
      doc.status === REPAIR_STATUS.CANCELLED &&
      doc.currentLocation?.type &&
      doc.currentLocation.type !== 'CUSTOMER_SITE',
  };
}

async function updateRepair({ actor, id, payload }) {
  const repair = await Repair.findById(id);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (CLOSED_OR_CANCELLED.includes(repair.status)) {
    throw new AppError(`Repair is ${repair.status} and locked`, 409, ERROR_CODES.REPAIR_LOCKED);
  }

  for (const field of [
    'itemName',
    'serialNumber',
    'problemDescription',
    'categoryId',
    'subcategoryId',
    'priority',
    'inspectionNotes',
  ]) {
    if (payload[field] !== undefined) repair[field] = payload[field];
  }
  if (payload.expectedCompletionDate !== undefined) {
    repair.expectedCompletionDate = payload.expectedCompletionDate
      ? new Date(payload.expectedCompletionDate)
      : null;
  }
  repair.updatedBy = actor.id;
  await repair.save();
  return repair;
}

async function assignRepair({ actor, id, userIds, leadId, currentLocation }) {
  const repair = await Repair.findById(id);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (CLOSED_OR_CANCELLED.includes(repair.status)) {
    throw new AppError(`Repair is ${repair.status} and locked`, 409, ERROR_CODES.REPAIR_LOCKED);
  }

  const users = await User.find({ _id: { $in: userIds } }).select('role status').lean();
  if (users.length !== userIds.length) {
    throw new AppError('One or more assigned users not found', 404, ERROR_CODES.NOT_FOUND);
  }
  for (const u of users) {
    if (u.status !== USER_STATUS.ACTIVE || !STAFF_ROLES.includes(u.role)) {
      throw new AppError('All assigned users must be active staff', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  const setPatch = {
    responsible: { userIds, leadId },
    updatedBy: actor.id,
  };
  const pushPatch = {};
  const now = new Date();

  if (currentLocation) {
    const validatedLoc = await validateLocationInput(currentLocation);
    pushPatch.movements = {
      from: repair.currentLocation,
      to: validatedLoc,
      fromCustodianId: repair.currentCustodianId || null,
      toCustodianId: leadId,
      note: 'Location updated on assignment',
      by: actor.id,
      at: now,
    };
    setPatch.currentLocation = validatedLoc;
  }

  if (repair.status === REPAIR_STATUS.NEW) {
    setPatch.status = REPAIR_STATUS.ASSIGNED;
    pushPatch.statusHistory = {
      from: REPAIR_STATUS.NEW,
      to: REPAIR_STATUS.ASSIGNED,
      by: actor.id,
      note: 'Assigned responsible staff',
      at: now,
    };
  }

  const updateOp = { $set: setPatch };
  if (Object.keys(pushPatch).length > 0) updateOp.$push = pushPatch;

  return Repair.findByIdAndUpdate(repair._id, updateOp, { new: true });
}

async function addMovement({ actor, repairId, to, toCustodianId = null, note = '' }) {
  const repair = await Repair.findById(repairId);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (!hasRepairManage(actor) && !isResponsibleForRepair(repair, actor.id)) {
    throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (CLOSED_OR_CANCELLED.includes(repair.status)) {
    throw new AppError(`Repair is ${repair.status} and locked`, 409, ERROR_CODES.REPAIR_LOCKED);
  }

  const validatedTo = await validateLocationInput(to);
  const now = new Date();

  return Repair.findByIdAndUpdate(
    repair._id,
    {
      $set: {
        currentLocation: validatedTo,
        currentCustodianId: toCustodianId,
        lastProgressAt: now,
        updatedBy: actor.id,
      },
      $push: {
        movements: {
          from: repair.currentLocation,
          to: validatedTo,
          fromCustodianId: repair.currentCustodianId || null,
          toCustodianId,
          note,
          by: actor.id,
          at: now,
        },
      },
    },
    { new: true }
  );
}

async function createRepairChallan({ actor, repairId, payload }) {
  const repair = await Repair.findById(repairId);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (repair.source === 'INTERNAL' || !repair.customerId) {
    throw new AppError(
      'INTERNAL repairs have no customer and cannot have a challan; use movements instead',
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  const challan = await challanService.createDraft({
    actor,
    payload: {
      transactionType: 'RETURNABLE',
      challanDate: new Date().toISOString(),
      customerId: repair.customerId.toString(),
      links: {
        repairId: repair.id,
        ...(repair.complaintId ? { complaintId: repair.complaintId.toString() } : {}),
        ...(repair.assetId ? { assetId: repair.assetId.toString() } : {}),
      },
      items: payload.items,
      remarks: payload.remarks || `Repair challan for ${repair.repairNo}`,
    },
  });

  await Repair.updateOne({ _id: repair._id }, { $addToSet: { challanIds: challan._id } });
  return challan;
}

async function uploadPhoto({ actor, repairId, file, stage = 'BEFORE' }) {
  const repair = await Repair.findById(repairId);
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (!hasRepairManage(actor) && !isResponsibleForRepair(repair, actor.id)) {
    throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if ((repair.photos || []).length >= env.REPAIR_MAX_PHOTOS) {
    throw new AppError(`Maximum ${env.REPAIR_MAX_PHOTOS} photos allowed`, 409, ERROR_CODES.ATTACHMENT_LIMIT_REACHED);
  }

  const detected = await FileType.fromBuffer(file.buffer);
  if (!detected || !ALLOWED_PHOTO_MIMES.has(detected.mime)) {
    throw new AppError('Unsupported photo type. Allowed: JPEG, PNG, WEBP', 415, ERROR_CODES.UNSUPPORTED_FILE_TYPE);
  }

  const processed = await sharp(file.buffer, { limitInputPixels: 20_000_000 })
    .rotate()
    .webp({ quality: 82 })
    .toBuffer();

  await fsp.mkdir(REPAIR_PRIVATE_ROOT, { recursive: true });
  const storageKey = `${crypto.randomUUID()}.webp`;
  await fsp.writeFile(path.join(REPAIR_PRIVATE_ROOT, storageKey), processed);

  repair.photos.push({
    stage: stage === 'AFTER' ? 'AFTER' : 'BEFORE',
    storageKey,
    mimeType: 'image/webp',
    sizeBytes: processed.length,
    uploadedBy: actor.id,
    uploadedAt: new Date(),
  });
  repair.updatedBy = actor.id;
  await repair.save();

  const added = repair.photos[repair.photos.length - 1];
  return {
    id: added._id.toString(),
    stage: added.stage,
    mimeType: added.mimeType,
    sizeBytes: added.sizeBytes,
    uploadedAt: added.uploadedAt,
  };
}

async function getPhotoSignedUrl({ repairId, photoId, actor }) {
  const repair = await Repair.findById(repairId).lean();
  if (!repair) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  if (!hasRepairManage(actor) && !isResponsibleForRepair(repair, actor.id)) {
    throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  }
  const p = (repair.photos || []).find((x) => x._id.toString() === photoId);
  if (!p) throw new AppError('Photo not found', 404, ERROR_CODES.NOT_FOUND);
  return buildSignedRepairPhotoUrl(repairId, photoId);
}

async function streamPhoto({ repairId, photoId, exp, sig }) {
  verifyRepairPhotoSignature(repairId, photoId, exp, sig);
  const repair = await Repair.findById(repairId).lean();
  if (!repair) throw new AppError('Photo not found', 404, ERROR_CODES.NOT_FOUND);
  const p = (repair.photos || []).find((x) => x._id.toString() === photoId);
  if (!p) throw new AppError('Photo not found', 404, ERROR_CODES.NOT_FOUND);
  const fullPath = path.resolve(REPAIR_PRIVATE_ROOT, p.storageKey);
  if (!fullPath.startsWith(REPAIR_PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid photo path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return { fullPath, mimeType: p.mimeType, sizeBytes: p.sizeBytes };
}

async function listMyRepairs(customerId) {
  const docs = await Repair.find({ customerId }).sort({ createdAt: -1 }).lean();
  return docs.map(formatCustomerRepair);
}

async function getMyRepairById(customerId, id) {
  const doc = await Repair.findOne({ _id: id, customerId }).lean();
  if (!doc) throw new AppError('Repair not found', 404, ERROR_CODES.NOT_FOUND);
  return formatCustomerRepair(doc);
}

module.exports = {
  listCategories,
  createCategory,
  updateCategory,
  listLocations,
  createLocation,
  updateLocation,
  createRepair,
  listRepairs,
  getRepairById,
  updateRepair,
  assignRepair,
  addMovement,
  createRepairChallan,
  uploadPhoto,
  getPhotoSignedUrl,
  streamPhoto,
  listMyRepairs,
  getMyRepairById,
};
