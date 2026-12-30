const mongoose = require('mongoose');

const ARTICLE_CATEGORIES = Object.freeze(['PRODUCT', 'APP_HELP', 'COMPLAINT', 'FAQ', 'SERVICE']);
const ARTICLE_LANGUAGES = Object.freeze(['en', 'gu', 'hi']);

const knowledgeArticleSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true, maxlength: 200 },
    content: { type: String, required: true, trim: true, maxlength: 4000 },
    category: { type: String, enum: ARTICLE_CATEGORIES, required: true },
    language: { type: String, enum: ARTICLE_LANGUAGES, default: 'en' },
    keywords: { type: [String], default: [] },
    sortOrder: { type: Number, default: 0 },
    isPublished: { type: Boolean, default: false },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
  },
  { timestamps: true, versionKey: false }
);

knowledgeArticleSchema.index({ isPublished: 1, category: 1, sortOrder: 1 });

const KnowledgeArticle = mongoose.model('KnowledgeArticle', knowledgeArticleSchema);
module.exports = { KnowledgeArticle, ARTICLE_CATEGORIES, ARTICLE_LANGUAGES };
