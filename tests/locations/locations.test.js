const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const { CustomerLocation } = require('../../models/CustomerLocation');
const { backfillLocations } = require('../../scripts/backfill-locations');
const { haversineMeters, buildMapUrl } = require('../../utils/geo');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.5: Customer Service Location Management', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createAndLogin(role, loginId, mobile, permissions = []) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const user = await User.create({
      name: `${role} ${loginId}`,
      role,
      loginId,
      mobile,
      passwordHash,
      loginMethod: LOGIN_METHODS.PASSWORD,
      permissions,
    });
    const login = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: loginId, password: 'Password123' });
    return { user, token: login.body.data.accessToken };
  }

  test('geo helpers compute distance and mapUrl correctly', () => {
    expect(haversineMeters(23.0225, 72.5714, 23.0225, 72.5714)).toBe(0);
    expect(buildMapUrl(23.0225, 72.5714)).toBe(
      'https://www.google.com/maps/search/?api=1&query=23.0225,72.5714'
    );
    expect(buildMapUrl(null, null)).toBeNull();
  });

  test('saved location CRUD, duplicate detection, reject (0,0), default uniqueness, and complaint snapshot isolation', async () => {
    const custA = await createAndLogin(ROLES.CUSTOMER, 'cus-000201', '+919876543210');
    const custB = await createAndLogin(ROLES.CUSTOMER, 'cus-000202', '+919876543211');

    // Reject (0,0)
    const zeroCoords = await request(app)
      .post('/api/v1/me/locations')
      .set('Authorization', `Bearer ${custA.token}`)
      .send({ label: 'Bad', latitude: 0, longitude: 0 });
    expect(zeroCoords.status).toBe(422);

    // Create saved location with GPS
    const l1 = await request(app)
      .post('/api/v1/me/locations')
      .set('Authorization', `Bearer ${custA.token}`)
      .send({
        label: 'Home',
        addressText: '10 SG Highway',
        city: 'Ahmedabad',
        pincode: '380054',
        latitude: 23.0225,
        longitude: 72.5714,
      });
    expect(l1.status).toBe(201);
    const locId1 = l1.body.data.location.id;
    expect(l1.body.data.location.mapUrl).toContain('23.0225,72.5714');

    // Duplicate within 30m returns existing entry (200)
    const dup = await request(app)
      .post('/api/v1/me/locations')
      .set('Authorization', `Bearer ${custA.token}`)
      .send({
        label: 'Home Duplicate',
        latitude: 23.02251,
        longitude: 72.57141,
      });
    expect(dup.status).toBe(200);
    expect(dup.body.data.location.id).toBe(locId1);

    // Create second distinct location
    const l2 = await request(app)
      .post('/api/v1/me/locations')
      .set('Authorization', `Bearer ${custA.token}`)
      .send({
        label: 'Office',
        addressText: '99 Prahlad Nagar Road',
        city: 'Ahmedabad',
        pincode: '380015',
      });
    const locId2 = l2.body.data.location.id;

    // Parallel set-default leaves exactly one default
    await Promise.all([
      request(app)
        .patch(`/api/v1/me/locations/${locId1}/default`)
        .set('Authorization', `Bearer ${custA.token}`),
      request(app)
        .patch(`/api/v1/me/locations/${locId2}/default`)
        .set('Authorization', `Bearer ${custA.token}`),
    ]);
    const defaultCount = await CustomerLocation.countDocuments({
      customerId: custA.user.id,
      isActive: true,
      isDefault: true,
    });
    expect(defaultCount).toBe(1);

    // Customer B cannot use Customer A's saved location -> 404
    const bSteal = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custB.token}`)
      .field('description', 'Trying to use another customer location')
      .field('location', JSON.stringify({ type: 'PREVIOUS', savedLocationId: locId1 }));
    expect(bSteal.status).toBe(404);

    // Customer A creates complaint with savedLocationId
    const c1 = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .field('description', 'Filter replacement needed at home')
      .field('location', JSON.stringify({ type: 'PREVIOUS', savedLocationId: locId1 }));
    expect(c1.status).toBe(201);
    const complaintId = c1.body.data.complaint.id;

    // Editing saved location does NOT alter existing complaint snapshot
    await request(app)
      .patch(`/api/v1/me/locations/${locId1}`)
      .set('Authorization', `Bearer ${custA.token}`)
      .send({ addressText: 'Completely New Address' });

    const cAfter = await request(app)
      .get(`/api/v1/me/complaints/${complaintId}`)
      .set('Authorization', `Bearer ${custA.token}`);
    expect(cAfter.body.data.complaint.location.addressText).toBe('10 SG Highway');

    // Deleting saved location makes future PREVIOUS use return 404
    await request(app)
      .delete(`/api/v1/me/locations/${locId1}`)
      .set('Authorization', `Bearer ${custA.token}`);

    const useDeleted = await request(app)
      .post('/api/v1/me/complaints')
      .set('Authorization', `Bearer ${custA.token}`)
      .field('description', 'Using deleted saved location')
      .field('location', JSON.stringify({ type: 'PREVIOUS', savedLocationId: locId1 }));
    expect(useDeleted.status).toBe(404);
  });

  test('staff scoping (Sales own customers only, no delete) and idempotent backfill script', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'adminloc', '+919876543210', [
      PERMISSIONS.CUSTOMER_VIEW,
      PERMISSIONS.CUSTOMER_MANAGE,
    ]);
    const salesA = await createAndLogin(ROLES.SALES, 'salesloca', '+919876543211');
    const salesB = await createAndLogin(ROLES.SALES, 'saleslocb', '+919876543212');

    const cust = await request(app)
      .post('/api/v1/customers')
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({ name: 'Site Customer', mobile: '9876543250' });
    const customerId = cust.body.data.customer.id;

    // Sales A can add location for own customer
    const addLoc = await request(app)
      .post(`/api/v1/customers/${customerId}/locations`)
      .set('Authorization', `Bearer ${salesA.token}`)
      .send({ label: 'Factory', addressText: 'Plot 5 GIDC Vatva', pincode: '382445' });
    expect(addLoc.status).toBe(201);
    const locId = addLoc.body.data.location.id;

    // Sales B gets 404 for Sales A's customer
    const bList = await request(app)
      .get(`/api/v1/customers/${customerId}/locations`)
      .set('Authorization', `Bearer ${salesB.token}`);
    expect(bList.status).toBe(404);

    // Sales A cannot delete (403)
    const sDel = await request(app)
      .delete(`/api/v1/customers/${customerId}/locations/${locId}`)
      .set('Authorization', `Bearer ${salesA.token}`);
    expect(sDel.status).toBe(403);

    // Admin can delete
    const aDel = await request(app)
      .delete(`/api/v1/customers/${customerId}/locations/${locId}`)
      .set('Authorization', `Bearer ${admin.token}`);
    expect(aDel.status).toBe(200);

    // Backfill run twice creates no duplicates
    const r1 = await backfillLocations();
    const r2 = await backfillLocations();
    expect(r2.created).toBe(0);
    expect(r1.scanned).toBe(r2.scanned);
  });
});
