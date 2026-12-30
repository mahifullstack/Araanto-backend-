const { z } = require('zod');
const { ARTICLE_CATEGORIES, ARTICLE_LANGUAGES } = require('../../models/KnowledgeArticle');

const objectIdString = z.string().regex(/^[0-9a-fA-F]{24}$/, 'Invalid ObjectId');

const sendMessageSchema = z
  .object({
    conversationId: objectIdString.optional().nullable(),
    message: z.string().trim().min(1).max(1000),
  })
  .strict();

const feedbackSchema = z
  .object({
    value: z.enum(['UP', 'DOWN']),
  })
  .strict();

const createArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200),
    content: z.string().trim().min(5).max(4000),
    category: z.enum(ARTICLE_CATEGORIES),
    language: z.enum(ARTICLE_LANGUAGES).optional().default('en'),
    keywords: z.array(z.string().trim().max(50)).optional().default([]),
    sortOrder: z.number().int().min(0).optional().default(0),
    isPublished: z.boolean().optional().default(false),
  })
  .strict();

const updateArticleSchema = z
  .object({
    title: z.string().trim().min(2).max(200).optional(),
    content: z.string().trim().min(5).max(4000).optional(),
    category: z.enum(ARTICLE_CATEGORIES).optional(),
    language: z.enum(ARTICLE_LANGUAGES).optional(),
    keywords: z.array(z.string().trim().max(50)).optional(),
    sortOrder: z.number().int().min(0).optional(),
    isPublished: z.boolean().optional(),
  })
  .strict();

module.exports = {
  sendMessageSchema,
  feedbackSchema,
  createArticleSchema,
  updateArticleSchema,
};
