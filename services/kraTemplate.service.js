const { ERROR_CODES } = require('../config/constants');
const AppError = require('../utils/AppError');
const User = require('../models/User');
const { KraTemplate } = require('../models/KraTemplate');
const { KraAssignment } = require('../models/KraAssignment');
const { getProvider } = require('./metrics');

function validateTemplateItems(role, items) {
  let totalWeight = 0;
  for (const item of items) {
    if (item.metricKey) {
      const provider = getProvider(item.metricKey);
      if (!provider) {
        throw new AppError(
          `Unknown metricKey: ${item.metricKey}`,
          422,
          ERROR_CODES.VALIDATION_ERROR
        );
      }
      if (!provider.appliesToRoles.includes(role)) {
        throw new AppError(
          `Metric "${item.metricKey}" does not apply to role ${role}`,
          422,
          ERROR_CODES.VALIDATION_ERROR
        );
      }
    }
    if (item.weightPercent !== null && item.weightPercent !== undefined) {
      totalWeight += item.weightPercent;
    }
  }
  if (totalWeight > 100) {
    throw new AppError(
      `Total weightPercent (${totalWeight}) cannot exceed 100`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }
}

async function listTemplates(query = {}) {
  const filter = {};
  if (query.role) filter.role = String(query.role).toUpperCase();
  if (query.isActive === 'true') filter.isActive = true;
  if (query.isActive === 'false') filter.isActive = false;
  return KraTemplate.find(filter).sort({ createdAt: -1 }).lean();
}

async function createTemplate({ body, actorId }) {
  validateTemplateItems(body.role, body.items);
  return KraTemplate.create({
    name: body.name,
    role: body.role,
    items: body.items,
    isActive: body.isActive ?? true,
    createdBy: actorId,
  });
}

async function updateTemplate({ id, body }) {
  const template = await KraTemplate.findById(id);
  if (!template) {
    throw new AppError('KRA template not found', 404, ERROR_CODES.NOT_FOUND);
  }
  if (body.items) {
    validateTemplateItems(template.role, body.items);
    template.items = body.items;
  }
  if (body.name !== undefined) template.name = body.name;
  if (body.isActive !== undefined) template.isActive = body.isActive;
  await template.save();
  return template;
}

async function assignTemplate({ body, actorId }) {
  if (String(body.userId) === String(actorId)) {
    throw new AppError(
      'You cannot assign KRA targets to yourself',
      403,
      ERROR_CODES.SELF_APPROVAL_DENIED
    );
  }
  if (body.periodStart > body.periodEnd) {
    throw new AppError('periodStart cannot be after periodEnd', 422, ERROR_CODES.VALIDATION_ERROR);
  }

  const [user, template] = await Promise.all([
    User.findById(body.userId).select('role').lean(),
    KraTemplate.findById(body.templateId).lean(),
  ]);
  if (!user) throw new AppError('Employee not found', 404, ERROR_CODES.NOT_FOUND);
  if (!template) throw new AppError('KRA template not found', 404, ERROR_CODES.NOT_FOUND);
  if (!template.isActive) {
    throw new AppError('KRA template is inactive', 409, ERROR_CODES.INVALID_STATUS_CHANGE);
  }
  if (template.role !== user.role) {
    throw new AppError(
      `Template role (${template.role}) does not match employee role (${user.role})`,
      422,
      ERROR_CODES.VALIDATION_ERROR
    );
  }

  try {
    // Deep copy items so future template edits never mutate past assignments
    const copiedItems = (template.items || []).map((it) => ({
      title: it.title,
      description: it.description,
      metricKey: it.metricKey,
      targetValue: it.targetValue,
      period: it.period,
      weightPercent: it.weightPercent,
    }));

    return await KraAssignment.create({
      userId: body.userId,
      templateId: body.templateId,
      templateNameSnapshot: template.name,
      roleSnapshot: user.role,
      periodStart: body.periodStart,
      periodEnd: body.periodEnd,
      items: copiedItems,
      createdBy: actorId,
    });
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(
        'This template is already assigned to this employee for the same period',
        409,
        ERROR_CODES.DUPLICATE_RESOURCE
      );
    }
    throw err;
  }
}

async function listAssignments(query = {}) {
  const filter = {};
  if (query.userId) filter.userId = query.userId;
  if (query.templateId) filter.templateId = query.templateId;
  if (query.periodStart) filter.periodStart = { $gte: query.periodStart };
  if (query.periodEnd) filter.periodEnd = { $lte: query.periodEnd };

  return KraAssignment.find(filter)
    .populate('userId', 'name mobile role')
    .sort({ periodStart: -1, createdAt: -1 })
    .lean();
}

module.exports = {
  listTemplates,
  createTemplate,
  updateTemplate,
  assignTemplate,
  listAssignments,
};
