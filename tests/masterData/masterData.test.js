const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const { ROLES, PERMISSIONS } = require('../../config/constants');
const User = require('../../models/User');
const Session = require('../../models/Session');
const { MasterValue } = require('../../models/MasterValue');
const { CategoryMapping } = require('../../models/CategoryMapping');
const { MasterAudit } = require('../../models/MasterAudit');
const { Complaint } = require('../../models/Complaint');
const { signAccessToken } = require('../../services/token.service');
const app = require('../../server');

let mongoServer;
let adminToken;
let salesToken;
let custToken;
let custUser;

async function makeToken(user) {
  const familyId = `md-fam-${user._id.toString()}`;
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
  await Promise.all([User.init(), MasterValue.init(), CategoryMapping.init(), MasterAudit.init()]);

  const admin = await User.create({
    name: 'MD Admin',
    loginMethod: 'PASSWORD',
    loginId: 'md_admin',
    mobile: '8800000001',
    email: 'md_admin@araanto.test',
    role: ROLES.ADMIN,
    permissions: [PERMISSIONS.MASTER_VIEW, PERMISSIONS.MASTER_MANAGE],
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  const sales = await User.create({
    name: 'MD Sales',
    loginMethod: 'PASSWORD',
    loginId: 'md_sales',
    mobile: '8800000002',
    email: 'md_sales@araanto.test',
    role: ROLES.SALES,
    status: 'ACTIVE',
    passwordHash: 'hashed',
  });

  custUser = await User.create({
    name: 'MD Customer',
    loginMethod: 'OTP',
    mobile: '8800000003',
    email: 'md_cust@araanto.test',
    role: ROLES.CUSTOMER,
    status: 'ACTIVE',
  });

  adminToken = await makeToken(admin);
  salesToken = await makeToken(sales);
  custToken = await makeToken(custUser);
});

afterAll(async () => {
  await mongoose.disconnect();
  if (mongoServer) await mongoServer.stop();
});

describe('Module 4.27 — Master Data & Category Management E2E', () => {
  test('Full Section 12 flow: create, map, lookups ETag/304, usage blocks delete, deactivate, audit, RBAC', async () => {
    // 1. Master types list
    const typesRes = await request(app)
      .get('/api/v1/master-types')
      .set('Authorization', `Bearer ${adminToken}`);
    expect(typesRes.status).toBe(200);
    expect(typesRes.body.data.items.some((t) => t.type === 'SERVICE_CATEGORY')).toBe(true);

    // 2. Create AREA master value
    const areaRes = await request(app)
      .post('/api/v1/master-data/AREA')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'NORTH_ZONE', name: 'North Zone' });
    expect(areaRes.status).toBe(201);
    const areaId = areaRes.body.data.item._id;

    // Duplicate name (case/space insensitive) blocked
    const dupArea = await request(app)
      .post('/api/v1/master-data/AREA')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ code: 'NORTH_ZONE_2', name: '  north   zone ' });
    expect(dupArea.status).toBe(409);
    expect(dupArea.body.error.code).toBe('MASTER_DUPLICATE');

    // 3. Create SERVICE_CATEGORY via adapter
    const catRes = await request(app)
      .post('/api/v1/master-data/SERVICE_CATEGORY')
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ name: 'CCTV Wiring', meta: { color: '#10B981' } });
    expect(catRes.status).toBe(201);
    const catId = catRes.body.data.item._id || catRes.body.data.item.id;

    // 4. Map SERVICE_CATEGORY to NORTH_ZONE
    const mapRes = await request(app)
      .put(`/api/v1/category-mappings/SERVICE_CATEGORY/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ areaIds: [areaId], locationIds: [] });
    expect(mapRes.status).toBe(200);

    // 5. Lookups with ETag/304
    const lookupRes = await request(app)
      .get(`/api/v1/lookups?types=SERVICE_CATEGORY,AREA&areaId=${areaId}`)
      .set('Authorization', `Bearer ${salesToken}`);
    expect(lookupRes.status).toBe(200);
    expect(lookupRes.body.data.SERVICE_CATEGORY.some((c) => c.id === String(catId))).toBe(true);
    expect(lookupRes.headers.etag).toBeTruthy();

    const lookup304 = await request(app)
      .get(`/api/v1/lookups?types=SERVICE_CATEGORY,AREA&areaId=${areaId}`)
      .set('Authorization', `Bearer ${salesToken}`)
      .set('If-None-Match', lookupRes.headers.etag);
    expect(lookup304.status).toBe(304);

    // Customer sees public types only (SERVICE_CATEGORY, NOT AREA)
    const custLookup = await request(app)
      .get('/api/v1/lookups?types=SERVICE_CATEGORY,AREA')
      .set('Authorization', `Bearer ${custToken}`);
    expect(custLookup.status).toBe(200);
    expect(custLookup.body.data.SERVICE_CATEGORY).toBeDefined();
    expect(custLookup.body.data.AREA).toBeUndefined();

    // 6. Use category in a Complaint -> DELETE fails with 409 MASTER_IN_USE
    await Complaint.create({
      complaintNo: 'CMP-MD-1',
      customerId: custUser._id,
      title: 'Wiring issue',
      serviceCategoryId: catId,
      location: { type: 'MANUAL', addressText: 'North' },
    });

    const delBlocked = await request(app)
      .delete(`/api/v1/master-data/SERVICE_CATEGORY/${catId}`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(delBlocked.status).toBe(409);
    expect(delBlocked.body.error.code).toBe('MASTER_IN_USE');

    // 7. Deactivate succeeds; hidden from lookups; audit recorded
    const deact = await request(app)
      .patch(`/api/v1/master-data/SERVICE_CATEGORY/${catId}/status`)
      .set('Authorization', `Bearer ${adminToken}`)
      .send({ isActive: false });
    expect(deact.status).toBe(200);

    const afterDeactLookup = await request(app)
      .get('/api/v1/lookups?types=SERVICE_CATEGORY')
      .set('Authorization', `Bearer ${salesToken}`);
    expect(afterDeactLookup.body.data.SERVICE_CATEGORY.some((c) => c.id === String(catId))).toBe(false);

    const hist = await request(app)
      .get(`/api/v1/master-data/SERVICE_CATEGORY/${catId}/history`)
      .set('Authorization', `Bearer ${adminToken}`);
    expect(hist.status).toBe(200);
    expect(hist.body.data.items.length).toBeGreaterThanOrEqual(2);

    // 8. Non-admin cannot write master data
    const nonAdmin = await request(app)
      .post('/api/v1/master-data/AREA')
      .set('Authorization', `Bearer ${salesToken}`)
      .send({ code: 'SOUTH', name: 'South' });
    expect(nonAdmin.status).toBe(403);
  });
});
