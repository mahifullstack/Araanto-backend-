const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
require('../../models/Session');
require('../../models/Otp');
require('../../models/Counter');
require('../../models/AuthAuditLog');
const { generateCustomerId } = require('../../utils/sequence');
const { normalizeMobile } = require('../../utils/mobile');
const { ROLES, LOGIN_METHODS } = require('../../config/constants');

describe('Step 2: Models, indexes, mobile normalization, and atomic Counter', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  test('normalizeMobile normalizes valid Indian numbers and rejects invalid ones', () => {
    expect(normalizeMobile('9876543210')).toBe('+919876543210');
    expect(normalizeMobile('+919876543210')).toBe('+919876543210');
    expect(normalizeMobile('5876543210')).toBeNull();
    expect(normalizeMobile('12345')).toBeNull();
  });

  test('20 parallel generateCustomerId calls produce 20 unique sequential IDs', async () => {
    const ids = await Promise.all(
      Array.from({ length: 20 }, () => generateCustomerId())
    );

    const unique = new Set(ids);
    expect(unique.size).toBe(20);
    expect(ids).toContain('CUS-000001');
    expect(ids).toContain('CUS-000020');
  });

  test('User toJSON strips sensitive fields and enforces unique mobile and email', async () => {
    const user = await User.create({
      name: 'Test Customer',
      role: ROLES.CUSTOMER,
      loginId: 'cus-000001',
      customerId: 'CUS-000001',
      mobile: '+919876543210',
      email: 'Customer@Example.com',
      passwordHash: 'hashed-secret',
      loginMethod: LOGIN_METHODS.PASSWORD,
    });

    const json = user.toJSON();
    expect(json.id).toBeTruthy();
    expect(json.email).toBe('customer@example.com');
    expect(json.passwordHash).toBeUndefined();
    expect(json.tokenVersion).toBeUndefined();
    expect(json.failedLoginCount).toBeUndefined();
    expect(json.lockedUntil).toBeUndefined();

    await expect(
      User.create({
        name: 'Duplicate Mobile',
        role: ROLES.CUSTOMER,
        mobile: '+919876543210',
        email: 'other@example.com',
        loginMethod: LOGIN_METHODS.PASSWORD,
      })
    ).rejects.toMatchObject({ code: 11000 });

    await expect(
      User.create({
        name: 'Duplicate Email',
        role: ROLES.CUSTOMER,
        mobile: '+919876543211',
        email: 'customer@example.com',
        loginMethod: LOGIN_METHODS.PASSWORD,
      })
    ).rejects.toMatchObject({ code: 11000 });
  });
});
