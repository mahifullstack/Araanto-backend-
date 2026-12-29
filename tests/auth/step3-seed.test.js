const bcrypt = require('bcryptjs');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const { seedSuperAdmin } = require('../../scripts/seed-super-admin');
const User = require('../../models/User');
const { ROLES } = require('../../config/constants');

describe('Step 3: Super Admin seed script', () => {
  const seedConfig = {
    SUPER_ADMIN_LOGIN_ID: 'superadmin',
    SUPER_ADMIN_NAME: 'Araanto Super Admin',
    SUPER_ADMIN_MOBILE: '9876543210',
    SUPER_ADMIN_PASSWORD: 'StrongPassword1',
    BCRYPT_ROUNDS: 4,
  };

  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  test('fails when SUPER_ADMIN_PASSWORD is missing (no default password)', async () => {
    await expect(
      seedSuperAdmin({
        config: { ...seedConfig, SUPER_ADMIN_PASSWORD: '' },
      })
    ).rejects.toThrow(/SUPER_ADMIN_PASSWORD/);
  });

  test('running twice is idempotent and creates only one SUPER_ADMIN', async () => {
    const first = await seedSuperAdmin({ config: seedConfig });
    const second = await seedSuperAdmin({ config: seedConfig });

    expect(first.action).toBe('created');
    expect(second.action).toBe('exists');

    const count = await User.countDocuments({ role: ROLES.SUPER_ADMIN });
    expect(count).toBe(1);
  });

  test('supports --reset-password and increments tokenVersion', async () => {
    await seedSuperAdmin({ config: seedConfig });

    const resetResult = await seedSuperAdmin({
      resetPassword: true,
      config: { ...seedConfig, SUPER_ADMIN_PASSWORD: 'NewPassword2' },
    });

    expect(resetResult.action).toBe('password_reset');

    const user = await User.findOne({ role: ROLES.SUPER_ADMIN }).select('+passwordHash');
    expect(user.tokenVersion).toBe(1);
    const matchesNew = await bcrypt.compare('NewPassword2', user.passwordHash);
    expect(matchesNew).toBe(true);
  });
});
