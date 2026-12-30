const crypto = require('crypto');
const { ERROR_CODES } = require('../../config/constants');
const AppError = require('../../utils/AppError');
const { MasterValue, normalizeMasterName } = require('../../models/MasterValue');
const { CategoryMapping } = require('../../models/CategoryMapping');
const { MasterAudit } = require('../../models/MasterAudit');
const { getTypeMeta } = require('./registry');
const { getUsageCounts } = require('./usage');
const adapter = require('./adapters/existingModel.adapter');

function assertType(type) {
  const meta = getTypeMeta(type);
  if (!meta) {
    throw new AppError(`Unknown master type: ${type}`, 404, ERROR_CODES.NOT_FOUND);
  }
  if (!meta.model) {
    throw new AppError(`Master type ${type} module is not available`, 404, ERROR_CODES.NOT_FOUND);
  }
  return meta;
}

async function writeAudit({ type, recordId, action, before, after, actorId }) {
  await MasterAudit.create({ type, recordId, action, before, after, actorId });
}

async function listMasterData(type, query = {}) {
  const meta = assertType(type);
  if (meta.source === 'MODEL') {
    return adapter.listFromAdapter(meta.model, query);
  }

  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = { type: meta.type };
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;
  if (query.parentId) filter.parentId = query.parentId;
  if (query.search) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { code: rx }];
  }

  const [items, total] = await Promise.all([
    MasterValue.find(filter)
      .sort({ sortOrder: 1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    MasterValue.countDocuments(filter),
  ]);

  return {
    items: items.map((d) => ({
      id: String(d._id),
      type: d.type,
      code: d.code,
      name: d.name,
      parentId: d.parentId ? String(d.parentId) : null,
      sortOrder: d.sortOrder,
      meta: d.meta || {},
      isSystem: Boolean(d.isSystem),
      isActive: Boolean(d.isActive),
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function createMasterValue({ type, body, actorId }) {
  const meta = assertType(type);
  if (!meta.allowCreate) {
    throw new AppError(`Creating values for ${meta.type} is not allowed`, 409, ERROR_CODES.MASTER_PROTECTED);
  }

  if (meta.source === 'MODEL') {
    const doc = await adapter.createInAdapter(meta.model, body);
    await writeAudit({ type: meta.type, recordId: doc._id, action: 'CREATE', before: null, after: doc.toObject(), actorId });
    return doc;
  }

  if (!body.code) {
    throw new AppError('code is required for MasterValue types', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  if (body.parentId) {
    const parent = await MasterValue.findOne({ _id: body.parentId, type: meta.type, parentId: null }).lean();
    if (!parent) {
      throw new AppError('Valid top-level parent not found', 422, ERROR_CODES.VALIDATION_ERROR);
    }
  }

  try {
    const doc = await MasterValue.create({
      type: meta.type,
      code: String(body.code).toUpperCase(),
      name: body.name,
      normalizedName: normalizeMasterName(body.name),
      parentId: body.parentId || null,
      sortOrder: body.sortOrder ?? 0,
      meta: body.meta || {},
      isSystem: false,
      isActive: body.isActive ?? true,
      createdBy: actorId,
      updatedBy: actorId,
    });
    await writeAudit({ type: meta.type, recordId: doc._id, action: 'CREATE', before: null, after: doc.toObject(), actorId });
    return doc;
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('Master value code or name already exists', 409, ERROR_CODES.MASTER_DUPLICATE);
    }
    throw err;
  }
}

async function updateMasterValue({ type, id, body, actorId }) {
  const meta = assertType(type);
  if (meta.source === 'MODEL') {
    const before = await meta.model.findById(id).lean();
    if (!before) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
    const updated = await adapter.updateInAdapter(meta.model, id, body);
    await writeAudit({ type: meta.type, recordId: updated._id, action: 'UPDATE', before, after: updated.toObject(), actorId });
    return updated;
  }

  const doc = await MasterValue.findOne({ _id: id, type: meta.type });
  if (!doc) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
  const before = doc.toObject();

  if (body.name !== undefined) {
    doc.name = body.name;
    doc.normalizedName = normalizeMasterName(body.name);
  }
  if (body.sortOrder !== undefined) doc.sortOrder = body.sortOrder;
  if (body.meta) doc.meta = { ...(doc.meta || {}), ...body.meta };
  doc.updatedBy = actorId;

  try {
    await doc.save();
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('Master value name already exists', 409, ERROR_CODES.MASTER_DUPLICATE);
    }
    throw err;
  }

  await writeAudit({ type: meta.type, recordId: doc._id, action: 'UPDATE', before, after: doc.toObject(), actorId });
  return doc;
}

async function setMasterStatus({ type, id, isActive, actorId }) {
  const meta = assertType(type);
  if (!isActive && !meta.allowDeactivate) {
    throw new AppError(`Deactivating ${meta.type} values is not allowed`, 409, ERROR_CODES.MASTER_PROTECTED);
  }

  if (!isActive) {
    const usage = await getUsageCounts(meta.type, id);
    if (usage.activeChildrenCount > 0) {
      throw new AppError(
        'Cannot deactivate a parent value that has active children',
        409,
        ERROR_CODES.MASTER_IN_USE,
        usage.counts
      );
    }
  }

  let doc;
  if (meta.source === 'MODEL') {
    doc = await adapter.updateInAdapter(meta.model, id, { isActive });
  } else {
    doc = await MasterValue.findOneAndUpdate(
      { _id: id, type: meta.type },
      { $set: { isActive, updatedBy: actorId } },
      { new: true }
    );
    if (!doc) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
  }

  await writeAudit({
    type: meta.type,
    recordId: doc._id,
    action: isActive ? 'ACTIVATE' : 'DEACTIVATE',
    before: { isActive: !isActive },
    after: { isActive },
    actorId,
  });
  return doc;
}

async function deleteMasterValue({ type, id, actorId }) {
  const meta = assertType(type);
  const doc = meta.source === 'MODEL'
    ? await meta.model.findById(id).lean()
    : await MasterValue.findOne({ _id: id, type: meta.type }).lean();
  if (!doc) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
  if (doc.isSystem) {
    throw new AppError('System values cannot be deleted', 409, ERROR_CODES.MASTER_PROTECTED);
  }

  const usage = await getUsageCounts(meta.type, id);
  if (!usage.hasUsageRegistry) {
    throw new AppError(
      'Cannot delete master value without registered usage checks; deactivate instead',
      409,
      ERROR_CODES.MASTER_PROTECTED
    );
  }
  if (usage.total > 0) {
    throw new AppError(
      'Master value is in use and cannot be deleted; deactivate instead',
      409,
      ERROR_CODES.MASTER_IN_USE,
      usage.counts
    );
  }

  if (meta.source === 'MODEL') await meta.model.deleteOne({ _id: id });
  else await MasterValue.deleteOne({ _id: id });

  await writeAudit({ type: meta.type, recordId: doc._id, action: 'DELETE', before: doc, after: null, actorId });
  return { deleted: true, id: String(doc._id) };
}

async function getLookups({ types = [], areaId = null, locationId = null, role }) {
  const isCustomer = role === 'CUSTOMER';
  const data = {};

  for (const rawType of types) {
    const meta = getTypeMeta(rawType);
    if (!meta || !meta.model) continue;
    if (isCustomer && !meta.isPublic) continue;

    const { items } = await listMasterData(meta.type, { isActive: 'true', limit: 100 });
    let filtered = items;

    // Mapped + unmapped categories returned when areaId or locationId provided
    if ((areaId || locationId) && meta.mappable) {
      const mappings = await CategoryMapping.find({ sourceType: meta.type }).lean();
      const mapById = new Map(mappings.map((m) => [String(m.categoryId), m]));
      filtered = items.filter((it) => {
        const m = mapById.get(it.id);
        if (!m || ((m.areaIds || []).length === 0 && (m.locationIds || []).length === 0)) {
          return true; // unmapped = available everywhere
        }
        const matchArea = areaId && (m.areaIds || []).some((a) => String(a) === String(areaId));
        const matchLoc = locationId && (m.locationIds || []).some((l) => String(l) === String(locationId));
        return Boolean(matchArea || matchLoc);
      });
    }

    data[meta.type] = filtered;
  }

  const etag = `W/"${crypto.createHash('sha1').update(JSON.stringify(data)).digest('hex')}"`;
  return { data, etag };
}

async function getHistory(type, id) {
  const meta = assertType(type);
  return MasterAudit.find({ type: meta.type, recordId: id }).sort({ createdAt: -1 }).limit(100).lean();
}

module.exports = {
  listMasterData,
  createMasterValue,
  updateMasterValue,
  setMasterStatus,
  deleteMasterValue,
  getLookups,
  getUsageCounts,
  getHistory,
};
