const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { KnowledgeArticle } = require('../../models/KnowledgeArticle');
const { ChatConversation } = require('../../models/ChatConversation');
const { ChatMessage } = require('../../models/ChatMessage');
const { ChatUsage } = require('../../models/ChatUsage');
const { signAccessToken } = require('../../services/token.service');
const { maskSensitiveDigits, buildSystemPrompt } = require('../../services/chat/context.service');
const app = require('../../server');

let mongoServer;
let adminToken;
let cust1Token;
let cust2Token;

async function makeToken(user) {
  const familyId = `cb-fam-${user._id.toString()}`;
  await Session.create({
    userId: user._id,
    familyId,
    tokenHash: `hash-${familyId}`,
    clientType: 'mobile',
    expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
  });
  return signAccessToken(user, familyId);
}

beforeAll(async () => {
  mongoServer = await MongoMemoryServer.create();
  await mongoose.connect(mongoServer.getUri());
  await Promise.all([
    User.init(),
    KnowledgeArticle.init(),
    ChatConversation.init(),
    ChatMessage.init(),
    ChatUsage.init(),
  ]);

  const admin = await User.create({
    name: 'CB Admin',
    loginMethod: 'PASSWORD',
    loginId: 'cb_admin',
    mobile: '9300000001',
    email: 'cb_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.CHATBOT_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  const cust1 = await User.create({
    name: 'CB Cust One',
    loginMethod: 'OTP',
    mobile: '9300000002',
    email: 'cb_cust1@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  const cust2 = await User.create({
    name: 'CB Cust Two',
    loginMethod: 'OTP',
    mobile: '9300000003',
    email: 'cb_cust2@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(admin);
  cust1Token = await makeToken(cust1);
  cust2Token = await makeToken(cust2);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.14 — AI Chatbot (Mock Provider)', () => {
  let conversationId;
  let assistantMessageId;

  test('maskSensitiveDigits redacts OTP, Aadhaar, and card numbers', () => {
    const out = maskSensitiveDigits('My OTP is 482910 and card 4111 1111 1111 1111');
    expect(out).not.toContain('482910');
    expect(out).not.toContain('4111 1111 1111 1111');
    expect(out).toContain('[REDACTED_OTP]');
    expect(out).toContain('[REDACTED_NUMBER]');
  });

  test('Unpublished knowledge articles never reach system prompt', async () => {
    await request(app)
      .post('/api/v1/knowledge-articles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'Secret Draft Article',
        content: 'TOP_SECRET_INTERNAL_TOKEN',
        category: 'FAQ',
        language: 'en',
        isPublished: false,
      });

    await request(app)
      .post('/api/v1/knowledge-articles')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({
        title: 'How to raise a complaint',
        content: 'Open Raise a Problem in the Araanto customer app.',
        category: 'COMPLAINT',
        language: 'en',
        keywords: ['complaint', 'problem'],
        isPublished: true,
      });

    const prompt = await buildSystemPrompt('How do I raise a complaint?');
    expect(prompt).toContain('How to raise a complaint');
    expect(prompt).not.toContain('TOP_SECRET_INTERNAL_TOKEN');
  });

  test('Full chat flow: config, send, ownership 404, feedback without customer identity, usage, delete', async () => {
    const cfg = await request(app)
      .get('/api/v1/chat/config')
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(cfg.status).toBe(200);
    expect(cfg.body.data.enabled).toBe(true);
    expect(cfg.body.data.disclaimer).toBeTruthy();

    const m1 = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ message: 'How do I raise a complaint? My OTP is 123456' });
    expect(m1.status).toBe(201);
    expect(m1.body.data.assistantMessage.content).toContain('Raise a Problem');
    expect(m1.body.data.userMessage.content).not.toContain('123456');
    conversationId = m1.body.data.conversationId;
    assistantMessageId = m1.body.data.assistantMessage._id;

    // Smoke safety advice
    const smoke = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ conversationId, message: 'My device is giving out smoke!' });
    expect(smoke.status).toBe(201);
    expect(smoke.body.data.assistantMessage.content.toLowerCase()).toContain('switch off power');

    // Another customer gets 404 on cust1's conversation
    const other = await request(app)
      .get(`/api/v1/chat/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${cust2Token}`);
    expect(other.status).toBe(404);

    // Feedback DOWN -> visible to Admin WITHOUT customer identity
    const fb = await request(app)
      .patch(`/api/v1/chat/messages/${assistantMessageId}/feedback`)
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ value: 'DOWN' });
    expect(fb.status).toBe(200);

    const adminFb = await request(app)
      .get('/api/v1/chat/feedback')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(adminFb.status).toBe(200);
    expect(adminFb.body.data.items.length).toBe(1);
    expect(adminFb.body.data.items[0].userId).toBeUndefined();

    // Admin usage endpoint
    const usage = await request(app)
      .get('/api/v1/chat/usage')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(usage.status).toBe(200);
    expect(usage.body.data.items[0].requests).toBe(2);

    // Delete conversation
    const del = await request(app)
      .delete(`/api/v1/chat/conversations/${conversationId}`)
      .set('Authorization', `Bearer ${cust1Token}`);
    expect(del.status).toBe(200);
    expect(del.body.data.deleted).toBe(true);
  });

  test('Daily limit enforces 429 CHAT_LIMIT_REACHED', async () => {
    const r = await request(app)
      .post('/api/v1/chat/messages')
      .set('Authorization', `Bearer ${cust1Token}`)
      .send({ message: 'Third message should hit limit=2' });
    expect(r.status).toBe(429);
    expect(r.body.error.code).toBe('CHAT_LIMIT_REACHED');
  });
});
