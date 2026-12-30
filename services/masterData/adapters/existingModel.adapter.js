const { ERROR_CODES } = require('../../../config/constants');
const AppError = require('../../../utils/AppError');

async function listFromAdapter(Model, query = {}) {
  const page = Math.max(1, Number(query.page) || 1);
  const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
  const filter = {};
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;
  if (query.search) {
    const rx = new RegExp(String(query.search).trim().replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.name = rx;
  }

  const [items, total] = await Promise.all([
    Model.find(filter)
      .sort({ sortOrder: 1, name: 1 })
      .skip((page - 1) * limit)
      .limit(limit)
      .lean(),
    Model.countDocuments(filter),
  ]);
  return {
    items: items.map((d) => ({
      id: String(d._id),
      name: d.name,
      slug: d.slug || null,
      code: d.code || null,
      isActive: d.isActive !== false,
      sortOrder: d.sortOrder ?? 0,
      meta: { color: d.color || null, iconKey: d.iconKey || null },
      isSystem: false,
    })),
    meta: { page, limit, total, pages: Math.ceil(total / limit) || 1 },
  };
}

async function createInAdapter(Model, body) {
  try {
    const payload = {
      name: body.name,
      isActive: body.isActive ?? true,
    };
    if (body.sortOrder !== undefined) payload.sortOrder = body.sortOrder;
    if (body.meta?.color !== undefined) payload.color = body.meta.color;
    if (body.meta?.iconKey !== undefined) payload.iconKey = body.meta.iconKey;
    return await Model.create(payload);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('Duplicate master entry', 409, ERROR_CODES.MASTER_DUPLICATE);
    }
    throw err;
  }
}

async function updateInAdapter(Model, id, body) {
  const update = {};
  if (body.name !== undefined) update.name = body.name;
  if (body.sortOrder !== undefined) update.sortOrder = body.sortOrder;
  if (body.isActive !== undefined) update.isActive = body.isActive;
  if (body.meta?.color !== undefined) update.color = body.meta.color;
  if (body.meta?.iconKey !== undefined) update.iconKey = body.meta.iconKey;

  try {
    const doc = await Model.findByIdAndUpdate(id, { $set: update }, { new: true, runValidators: true });
    if (!doc) throw new AppError('Master value not found', 404, ERROR_CODES.NOT_FOUND);
    return doc;
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError('Duplicate master entry', 409, ERROR_CODES.MASTER_DUPLICATE);
    }
    throw err;
  }
}

module.exports = {
  listFromAdapter,
  createInAdapter,
  updateInAdapter,
};
