const crypto = require('crypto');
const fsp = require('fs/promises');
const path = require('path');
const FileType = require('file-type');
const { env } = require('../config/env');
const { ERROR_CODES, ROLES, USER_STATUS } = require('../config/constants');
const AppError = require('../utils/AppError');
const { generateAssetNo } = require('../utils/sequence');
const { escapeRegex } = require('../utils/text');
const { Asset, ASSET_STATUS } = require('../models/Asset');
const { AssetCategory } = require('../models/AssetCategory');
const { AssetActivity, ASSET_ACTIVITY_EVENTS } = require('../models/AssetActivity');
const { CustomerLocation } = require('../models/CustomerLocation');
const { Complaint, COMPLAINT_STATUS } = require('../models/Complaint');
const User = require('../models/User');

const ASSET_PRIVATE_ROOT = path.resolve(__dirname, '..', 'storage', 'private', 'assets');
const ALLOWED_ASSET_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'application/pdf']);

const ALLOWED_STATUS_TRANSITIONS = Object.freeze({
  [ASSET_STATUS.ACTIVE]: [
    ASSET_STATUS.UNDER_REPAIR,
    ASSET_STATUS.INACTIVE,
    ASSET_STATUS.REPLACED,
    ASSET_STATUS.REMOVED,
  ],
  [ASSET_STATUS.UNDER_REPAIR]: [
    ASSET_STATUS.ACTIVE,
    ASSET_STATUS.REPLACED,
    ASSET_STATUS.REMOVED,
  ],
  [ASSET_STATUS.INACTIVE]: [
    ASSET_STATUS.ACTIVE,
    ASSET_STATUS.REPLACED,
    ASSET_STATUS.REMOVED,
  ],
  [ASSET_STATUS.REPLACED]: [],
  [ASSET_STATUS.REMOVED]: [],
});

function buildSignedAssetFileUrl(assetId, fileId) {
  const exp = Math.floor(Date.now() / 1000) + env.MEDIA_URL_EXPIRY_SECONDS;
  const payload = `${assetId}:${fileId}:${exp}`;
  const sig = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  return {
    url: `${env.PUBLIC_BASE_URL}/api/v1/assets/files/${assetId}/${fileId}?exp=${exp}&sig=${sig}`,
    expiresAt: new Date(exp * 1000).toISOString(),
  };
}

function verifyAssetFileSignature(assetId, fileId, exp, sig) {
  const expNum = Number(exp);
  if (!expNum || !sig || expNum < Math.floor(Date.now() / 1000)) {
    throw new AppError('Signed URL expired or invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  const payload = `${assetId}:${fileId}:${expNum}`;
  const expected = crypto.createHmac('sha256', env.MEDIA_URL_SECRET).update(payload).digest('hex');
  const a = Buffer.from(String(sig), 'utf8');
  const b = Buffer.from(expected, 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    throw new AppError('Signed URL signature invalid', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
}

function buildAssetSummary(asset) {
  if (!asset) return null;
  return {
    id: asset._id ? asset._id.toString() : asset.id,
    assetNo: asset.assetNo,
    name: asset.name,
    type: asset.type || '',
    brand: asset.brand || '',
    model: asset.model || '',
    serialNumber: asset.serialNumber || null,
    status: asset.status,
    placement: asset.site?.placement || '',
    warrantyEndDate: asset.warrantyEndDate || null,
  };
}

function formatCustomerAsset(asset) {
  return {
    id: asset._id ? asset._id.toString() : asset.id,
    assetNo: asset.assetNo,
    name: asset.name,
    categoryId: asset.categoryId ? asset.categoryId.toString() : null,
    type: asset.type || '',
    brand: asset.brand || '',
    model: asset.model || '',
    serialNumber: asset.serialNumber || null,
    placement: asset.site?.placement || '',
    status: asset.status,
    installedOn: asset.installation?.installedOn || null,
    warrantyEndDate: asset.warrantyEndDate || null,
    files: (asset.files || [])
      .filter((f) => f.visibleToCustomer === true)
      .map((f) => ({
        id: f._id ? f._id.toString() : f.id,
        mimeType: f.mimeType,
        sizeBytes: f.sizeBytes,
        originalName: f.originalName,
        uploadedAt: f.uploadedAt,
      })),
  };
}

// --- Categories ---
async function listCategories() {
  return AssetCategory.find().sort({ sortOrder: 1, name: 1 });
}

async function createCategory(payload) {
  try {
    return await AssetCategory.create(payload);
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Asset category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

async function updateCategory(id, payload) {
  try {
    const doc = await AssetCategory.findByIdAndUpdate(id, { $set: payload }, { new: true });
    if (!doc) throw new AppError('Asset category not found', 404, ERROR_CODES.NOT_FOUND);
    return doc;
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('Asset category name already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }
}

// --- Assets ---
async function createAsset({ actor, payload }) {
  let customerId = payload.customerId || null;
  let siteSnapshot = null;
  let installedBy = payload.installedBy || [];

  if (payload.workTicketId) {
    const wt = await Complaint.findById(payload.workTicketId).lean();
    if (!wt) throw new AppError('Work ticket not found', 404, ERROR_CODES.NOT_FOUND);
    if (customerId && wt.customerId.toString() !== customerId) {
      throw new AppError(
        'Work ticket belongs to a different customer',
        409,
        ERROR_CODES.ASSET_CUSTOMER_MISMATCH
      );
    }
    customerId = wt.customerId.toString();
    siteSnapshot = wt.location || null;
    if (installedBy.length === 0 && wt.assignment?.engineers?.length) {
      installedBy = wt.assignment.engineers.map((e) => e.engineerId);
    }
  }

  const customer = await User.findOne({ _id: customerId, role: ROLES.CUSTOMER });
  if (!customer) {
    throw new AppError('Customer not found', 404, ERROR_CODES.NOT_FOUND);
  }

  const category = await AssetCategory.findOne({ _id: payload.categoryId, isActive: true });
  if (!category) {
    throw new AppError('Active asset category not found', 404, ERROR_CODES.NOT_FOUND);
  }

  if (payload.savedLocationId) {
    const loc = await CustomerLocation.findOne({
      _id: payload.savedLocationId,
      customerId,
      isActive: true,
    }).lean();
    if (!loc) {
      throw new AppError(
        'Saved location not found for this customer',
        404,
        ERROR_CODES.NOT_FOUND
      );
    }
    const coords = loc.geo?.coordinates;
    siteSnapshot = {
      type: loc.source || 'MANUAL',
      latitude: Array.isArray(coords) ? coords[1] : null,
      longitude: Array.isArray(coords) ? coords[0] : null,
      accuracy: loc.accuracy ?? null,
      addressText: loc.addressText || '',
      landmark: loc.landmark || '',
      city: loc.city || '',
      pincode: loc.pincode || '',
      savedLocationId: loc._id,
    };
  }

  const assetNo = await generateAssetNo();
  let asset;
  try {
    asset = await Asset.create({
      assetNo,
      customerId,
      name: payload.name,
      categoryId: category._id,
      type: payload.type || '',
      brand: payload.brand || '',
      model: payload.model || '',
      serialNumber: payload.serialNumber || null,
      referenceNumber: payload.referenceNumber || '',
      site: {
        savedLocationId: payload.savedLocationId || null,
        snapshot: siteSnapshot,
        placement: payload.placement || '',
      },
      installation: {
        installedOn: payload.installedOn ? new Date(payload.installedOn) : null,
        installedBy,
        workTicketId: payload.workTicketId || null,
        notes: payload.installationNotes || '',
      },
      warrantyEndDate: payload.warrantyEndDate ? new Date(payload.warrantyEndDate) : null,
      status: ASSET_STATUS.ACTIVE,
      createdBy: actor.id,
      updatedBy: actor.id,
    });
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError(
        'An asset with this serial number already exists',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }

  await AssetActivity.create({
    assetId: asset._id,
    event: ASSET_ACTIVITY_EVENTS.CREATED,
    actorId: actor.id,
    note: `Asset ${asset.assetNo} registered`,
  });

  return asset;
}

async function listAssets({ query }) {
  const filter = {};
  if (query.customerId) filter.customerId = query.customerId;
  if (query.categoryId) filter.categoryId = query.categoryId;
  if (query.status) filter.status = query.status;

  if (query.search) {
    const re = new RegExp(escapeRegex(query.search), 'i');
    const matchedCustomers = await User.find({ role: ROLES.CUSTOMER, name: re })
      .select('_id')
      .lean();
    const custIds = matchedCustomers.map((u) => u._id);
    filter.$or = [
      { assetNo: re },
      { name: re },
      { serialNumber: re },
      ...(custIds.length ? [{ customerId: { $in: custIds } }] : []),
    ];
  }

  const page = query.page || 1;
  const limit = query.limit || 20;
  const skip = (page - 1) * limit;

  const [docs, total] = await Promise.all([
    Asset.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Asset.countDocuments(filter),
  ]);

  return {
    assets: docs.map((d) => d.toJSON()),
    meta: { total, page, limit, totalPages: Math.ceil(total / limit) || 1 },
  };
}

async function getAssetById(id) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  return asset;
}

async function updateAsset({ actor, id, payload }) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);

  const changes = [];
  const track = (field, nextVal) => {
    if (nextVal !== undefined && String(asset[field] ?? '') !== String(nextVal ?? '')) {
      changes.push({ field, from: asset[field], to: nextVal });
      asset[field] = nextVal;
    }
  };

  if (payload.categoryId !== undefined) {
    const cat = await AssetCategory.findOne({ _id: payload.categoryId, isActive: true });
    if (!cat) throw new AppError('Active asset category not found', 404, ERROR_CODES.NOT_FOUND);
    track('categoryId', cat._id);
  }
  track('name', payload.name);
  track('type', payload.type);
  track('brand', payload.brand);
  track('model', payload.model);
  if (payload.serialNumber !== undefined) track('serialNumber', payload.serialNumber);
  track('referenceNumber', payload.referenceNumber);
  if (payload.placement !== undefined) {
    changes.push({ field: 'site.placement', from: asset.site?.placement || '', to: payload.placement });
    asset.site.placement = payload.placement;
  }
  if (payload.savedLocationId !== undefined) {
    const loc = await CustomerLocation.findOne({
      _id: payload.savedLocationId,
      customerId: asset.customerId,
      isActive: true,
    }).lean();
    if (!loc) throw new AppError('Saved location not found for this customer', 404, ERROR_CODES.NOT_FOUND);
    const coords = loc.geo?.coordinates;
    asset.site.savedLocationId = loc._id;
    asset.site.snapshot = {
      type: loc.source || 'MANUAL',
      latitude: Array.isArray(coords) ? coords[1] : null,
      longitude: Array.isArray(coords) ? coords[0] : null,
      accuracy: loc.accuracy ?? null,
      addressText: loc.addressText || '',
      landmark: loc.landmark || '',
      city: loc.city || '',
      pincode: loc.pincode || '',
      savedLocationId: loc._id,
    };
    changes.push({ field: 'site.savedLocationId', from: null, to: loc._id });
  }
  if (payload.installedOn !== undefined) {
    asset.installation.installedOn = new Date(payload.installedOn);
  }
  if (payload.installationNotes !== undefined) {
    asset.installation.notes = payload.installationNotes;
  }
  if (payload.warrantyEndDate !== undefined) {
    asset.warrantyEndDate = payload.warrantyEndDate ? new Date(payload.warrantyEndDate) : null;
  }

  asset.updatedBy = actor.id;
  try {
    await asset.save();
  } catch (err) {
    if (err.code === 11000) {
      throw new AppError('An asset with this serial number already exists', 409, ERROR_CODES.DUPLICATE_RESOURCE);
    }
    throw err;
  }

  if (changes.length > 0) {
    await AssetActivity.create({
      assetId: asset._id,
      event: ASSET_ACTIVITY_EVENTS.UPDATED,
      actorId: actor.id,
      changes,
    });
  }

  return asset;
}

async function updateAssetStatus({ actor, id, status, reason, replacedByAssetId }) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);

  const allowed = ALLOWED_STATUS_TRANSITIONS[asset.status] || [];
  if (!allowed.includes(status)) {
    throw new AppError(
      `Invalid asset status transition from ${asset.status} to ${status}`,
      409,
      ERROR_CODES.INVALID_STATUS_CHANGE
    );
  }

  if (status === ASSET_STATUS.REPLACED) {
    if (!replacedByAssetId) {
      throw new AppError(
        'replacedByAssetId is required when status is REPLACED',
        422,
        ERROR_CODES.VALIDATION_ERROR
      );
    }
    const replacement = await Asset.findById(replacedByAssetId).lean();
    if (!replacement) {
      throw new AppError('Replacement asset not found', 404, ERROR_CODES.NOT_FOUND);
    }
    if (replacement.customerId.toString() !== asset.customerId.toString()) {
      throw new AppError(
        'Replacement asset must belong to the same customer',
        409,
        ERROR_CODES.ASSET_CUSTOMER_MISMATCH
      );
    }
  }

  const prevStatus = asset.status;
  const setPatch = { status, updatedBy: actor.id };
  if (status === ASSET_STATUS.REPLACED && replacedByAssetId) {
    setPatch.replacedByAssetId = replacedByAssetId;
  }

  const updated = await Asset.findOneAndUpdate(
    { _id: asset._id, status: prevStatus },
    { $set: setPatch },
    { new: true }
  );
  if (!updated) {
    throw new AppError('Asset status changed concurrently', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }

  await AssetActivity.create({
    assetId: updated._id,
    event: ASSET_ACTIVITY_EVENTS.STATUS_CHANGED,
    actorId: actor.id,
    changes: [{ field: 'status', from: prevStatus, to: status }],
    note: reason,
  });

  return updated;
}

// --- Files ---
async function addAssetFile({ actor, id, file }) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);

  if ((asset.files || []).length >= env.ASSET_MAX_FILES) {
    throw new AppError(
      `Maximum ${env.ASSET_MAX_FILES} files allowed per asset`,
      409,
      ERROR_CODES.ATTACHMENT_LIMIT_REACHED
    );
  }

  const detected = await FileType.fromBuffer(file.buffer);
  if (!detected || !ALLOWED_ASSET_MIMES.has(detected.mime)) {
    throw new AppError(
      'Unsupported file type. Allowed: JPEG, PNG, WEBP, PDF',
      415,
      ERROR_CODES.UNSUPPORTED_FILE_TYPE
    );
  }

  await fsp.mkdir(ASSET_PRIVATE_ROOT, { recursive: true });
  const storageKey = `${crypto.randomUUID()}.${detected.ext}`;
  const fullPath = path.join(ASSET_PRIVATE_ROOT, storageKey);
  await fsp.writeFile(fullPath, file.buffer);

  const entry = {
    storageKey,
    mimeType: detected.mime,
    sizeBytes: file.buffer.length,
    originalName: file.originalname || '',
    visibleToCustomer: false,
    uploadedBy: actor.id,
    uploadedAt: new Date(),
  };

  asset.files.push(entry);
  asset.updatedBy = actor.id;
  await asset.save();

  const added = asset.files[asset.files.length - 1];
  await AssetActivity.create({
    assetId: asset._id,
    event: ASSET_ACTIVITY_EVENTS.FILE_ADDED,
    actorId: actor.id,
    note: `File added: ${entry.originalName || storageKey}`,
  });

  return {
    id: added._id.toString(),
    mimeType: added.mimeType,
    sizeBytes: added.sizeBytes,
    originalName: added.originalName,
    visibleToCustomer: added.visibleToCustomer,
    uploadedAt: added.uploadedAt,
  };
}

async function updateAssetFileVisibility({ actor, id, fileId, visibleToCustomer }) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  const f = asset.files.id(fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);

  f.visibleToCustomer = visibleToCustomer;
  asset.updatedBy = actor.id;
  await asset.save();
  return { id: f._id.toString(), visibleToCustomer: f.visibleToCustomer };
}

async function removeAssetFile({ actor, id, fileId }) {
  const asset = await Asset.findById(id);
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  const f = asset.files.id(fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);

  const key = f.storageKey;
  f.deleteOne();
  asset.updatedBy = actor.id;
  await asset.save();

  try {
    await fsp.unlink(path.join(ASSET_PRIVATE_ROOT, key));
  } catch (err) {
    if (err.code !== 'ENOENT') {
      // ignore cleanup error
    }
  }

  await AssetActivity.create({
    assetId: asset._id,
    event: ASSET_ACTIVITY_EVENTS.FILE_REMOVED,
    actorId: actor.id,
    note: `File removed: ${fileId}`,
  });
  return { deleted: true };
}

async function getAssetFileSignedUrl({ id, fileId, requireVisibleToCustomer = false }) {
  const asset = await Asset.findById(id).lean();
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (asset.files || []).find((x) => x._id.toString() === fileId);
  if (!f || (requireVisibleToCustomer && !f.visibleToCustomer)) {
    throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  }
  return buildSignedAssetFileUrl(id, fileId);
}

async function streamAssetFile({ id, fileId, exp, sig }) {
  verifyAssetFileSignature(id, fileId, exp, sig);
  const asset = await Asset.findById(id).lean();
  if (!asset) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const f = (asset.files || []).find((x) => x._id.toString() === fileId);
  if (!f) throw new AppError('File not found', 404, ERROR_CODES.NOT_FOUND);
  const fullPath = path.resolve(ASSET_PRIVATE_ROOT, f.storageKey);
  if (!fullPath.startsWith(ASSET_PRIVATE_ROOT + path.sep)) {
    throw new AppError('Invalid file path', 403, ERROR_CODES.MEDIA_LINK_INVALID);
  }
  return { fullPath, mimeType: f.mimeType, sizeBytes: f.sizeBytes };
}

// --- Customer & Engineer helpers ---
async function listMyAssets(customerId) {
  const docs = await Asset.find({ customerId }).sort({ createdAt: -1 }).lean();
  return docs.map(formatCustomerAsset);
}

async function getMyAssetById(customerId, assetId) {
  const asset = await Asset.findOne({ _id: assetId, customerId }).lean();
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  return formatCustomerAsset(asset);
}

async function getEngineerJobAsset(engineerId, complaintId) {
  const complaint = await Complaint.findById(complaintId).lean();
  if (!complaint) throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  const isAssigned = (complaint.assignment?.engineers || []).some(
    (e) => e.engineerId.toString() === engineerId
  );
  if (!isAssigned) throw new AppError('Job not found', 404, ERROR_CODES.NOT_FOUND);
  if (!complaint.assetId) throw new AppError('No asset linked to this job', 404, ERROR_CODES.NOT_FOUND);

  const asset = await Asset.findById(complaint.assetId).lean();
  if (!asset) throw new AppError('Asset not found', 404, ERROR_CODES.NOT_FOUND);
  return { complaint, asset };
}

module.exports = {
  ASSET_PRIVATE_ROOT,
  buildAssetSummary,
  formatCustomerAsset,
  listCategories,
  createCategory,
  updateCategory,
  createAsset,
  listAssets,
  getAssetById,
  updateAsset,
  updateAssetStatus,
  addAssetFile,
  updateAssetFileVisibility,
  removeAssetFile,
  getAssetFileSignedUrl,
  streamAssetFile,
  listMyAssets,
  getMyAssetById,
  getEngineerJobAsset,
};
