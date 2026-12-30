const asyncHandler = require('../utils/asyncHandler');
const { sendSuccess } = require('../utils/response');
const AppError = require('../utils/AppError');
const { ERROR_CODES } = require('../config/constants');
const { KnowledgeArticle } = require('../models/KnowledgeArticle');

const listArticles = asyncHandler(async (req, res) => {
  const filter = {};
  if (req.query.category) filter.category = req.query.category;
  if (req.query.language) filter.language = req.query.language;
  if (req.query.isPublished === 'true') filter.isPublished = true;
  if (req.query.isPublished === 'false') filter.isPublished = false;
  const items = await KnowledgeArticle.find(filter).sort({ sortOrder: 1, updatedAt: -1 }).lean();
  return sendSuccess(res, { message: 'Knowledge articles fetched', data: { items } });
});

const createArticle = asyncHandler(async (req, res) => {
  const article = await KnowledgeArticle.create({
    ...req.body,
    createdBy: req.user.id,
  });
  return sendSuccess(res, { statusCode: 201, message: 'Knowledge article created', data: { article } });
});

const updateArticle = asyncHandler(async (req, res) => {
  const article = await KnowledgeArticle.findByIdAndUpdate(
    req.params.id,
    { $set: req.body },
    { new: true, runValidators: true }
  );
  if (!article) throw new AppError('Knowledge article not found', 404, ERROR_CODES.NOT_FOUND);
  return sendSuccess(res, { message: 'Knowledge article updated', data: { article } });
});

module.exports = {
  listArticles,
  createArticle,
  updateArticle,
};
