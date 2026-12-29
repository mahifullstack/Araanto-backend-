const request = require('supertest');
const bcrypt = require('bcryptjs');
const app = require('../../server');
const { connectTestDB, clearTestDB, closeTestDB } = require('../setup/db');
const User = require('../../models/User');
const Notification = require('../../models/Notification');
const { getIstDayBounds, addDaysIst, isInQuietHours } = require('../../utils/dates');
const { processDueReminders } = require('../../services/reminder.service');
const { ROLES, LOGIN_METHODS, PERMISSIONS } = require('../../config/constants');

describe('Module 4.16: Task Management - New, Today & Upcoming + Reminders', () => {
  beforeAll(async () => {
    await connectTestDB();
  });

  afterEach(async () => {
    jest.useRealTimers();
    await clearTestDB();
  });

  afterAll(async () => {
    await closeTestDB();
  });

  async function createAndLogin(role, loginId, mobile, name, permissions = []) {
    const passwordHash = await bcrypt.hash('Password123', 4);
    const user = await User.create({
      name,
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

  test('IST quiet hours check crosses midnight correctly', () => {
    // 22:00 IST = 16:30 UTC
    expect(isInQuietHours(new Date('2026-12-29T16:30:00Z'), '21:00', '08:00')).toBe(true);
    // 07:30 IST = 02:00 UTC
    expect(isInQuietHours(new Date('2026-12-29T02:00:00Z'), '21:00', '08:00')).toBe(true);
    // 10:00 IST = 04:30 UTC
    expect(isInQuietHours(new Date('2026-12-29T04:30:00Z'), '21:00', '08:00')).toBe(false);
  });

  test('Section 17 End-to-End Acceptance Test', async () => {
    const admin = await createAndLogin(ROLES.ADMIN, 'admintsk', '+919876543210', 'Admin Task', [
      PERMISSIONS.TASK_VIEW,
      PERMISSIONS.TASK_MANAGE,
      PERMISSIONS.COMPLAINT_VIEW,
      PERMISSIONS.ASSIGNMENT_MANAGE,
    ]);
    const cust = await createAndLogin(ROLES.CUSTOMER, 'cus-000401', '+919876543211', 'Apex Corp');
    const eng1 = await createAndLogin(ROLES.ENGINEER, 'engtsk1', '+919876543212', 'Eng One');
    const eng2 = await createAndLogin(ROLES.ENGINEER, 'engtsk2', '+919876543213', 'Eng Two');

    // 1. Admin creates service category and WORK task
    const catRes = await request(app)
      .post('/api/v1/service-categories')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({ name: 'CCTV', color: '#10B981', iconKey: 'cctv' });
    expect(catRes.status).toBe(201);
    const categoryId = catRes.body.data.category.id;

    const workRes = await request(app)
      .post('/api/v1/tasks')
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        customerId: cust.user.id,
        title: 'Install 4 CCTV cameras',
        description: 'Mount and wire 4 dome cameras at entrance',
        serviceCategoryId: categoryId,
        location: { type: 'MANUAL', addressText: '12 SG Highway, Ahmedabad' },
      });
    expect(workRes.status).toBe(201);
    const taskId = workRes.body.data.task.id;
    expect(workRes.body.data.task.taskType).toBe('WORK');
    expect(workRes.body.data.task.stars).toBe(3);

    // 2. Assign two engineers for tomorrow (IST)
    const { startOfDay: todayStart } = getIstDayBounds(new Date());
    const tomorrowNoon = new Date(addDaysIst(todayStart, 1).getTime() + 12 * 60 * 60 * 1000);

    const assignRes = await request(app)
      .put(`/api/v1/complaints/${taskId}/assignment`)
      .set('Authorization', `Bearer ${admin.token}`)
      .send({
        engineerIds: [eng1.user.id, eng2.user.id],
        leadId: eng1.user.id,
        scheduledStart: tomorrowNoon.toISOString(),
        durationMinutes: 90,
        assignmentVersion: 0,
      });
    expect(assignRes.status).toBe(200);

    // 3. Engineer 1 sees task in NEW and UPCOMING, not TODAY
    const counts1 = await request(app)
      .get('/api/v1/engineer/tasks/counts')
      .set('Authorization', `Bearer ${eng1.token}`);
    expect(counts1.body.data.counts).toMatchObject({ new: 1, upcoming: 1, today: 0 });

    // 4. Engineer 1 opens it -> leaves NEW
    const detail1 = await request(app)
      .get(`/api/v1/engineer/tasks/${taskId}`)
      .set('Authorization', `Bearer ${eng1.token}`);
    expect(detail1.status).toBe(200);

    const countsAfterSeen = await request(app)
      .get('/api/v1/engineer/tasks/counts')
      .set('Authorization', `Bearer ${eng1.token}`);
    expect(countsAfterSeen.body.data.counts.new).toBe(0);

    // 5. Simulate moving to tomorrow: now in TODAY, not UPCOMING
    const twoHoursAfterTomorrow = new Date(tomorrowNoon.getTime() + 2 * 60 * 60 * 1000);
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'setTimeout', 'clearTimeout'] });
    jest.setSystemTime(twoHoursAfterTomorrow);

    const eng1TomorrowLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'engtsk1', password: 'Password123' });
    const eng1TomorrowToken = eng1TomorrowLogin.body.data.accessToken;

    const tomorrowCounts = await request(app)
      .get('/api/v1/engineer/tasks/counts')
      .set('Authorization', `Bearer ${eng1TomorrowToken}`);
    expect(tomorrowCounts.body.data.counts.today).toBe(1);
    expect(tomorrowCounts.body.data.counts.upcoming).toBe(0);

    // 6. Move one more day -> isOverdue true & OVERDUE rule notifies each engineer ONCE
    const dayAfter = new Date(addDaysIst(tomorrowNoon, 1).getTime());
    jest.setSystemTime(dayAfter);

    const eng1OverdueLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'engtsk1', password: 'Password123' });
    const eng1OverdueToken = eng1OverdueLogin.body.data.accessToken;

    const overdueCounts = await request(app)
      .get('/api/v1/engineer/tasks/counts')
      .set('Authorization', `Bearer ${eng1OverdueToken}`);
    expect(overdueCounts.body.data.counts.overdue).toBe(1);

    const adminOverdueLogin = await request(app)
      .post('/api/v1/auth/login')
      .set('X-Client-Type', 'mobile')
      .send({ identifier: 'admintsk', password: 'Password123' });
    const adminOverdueToken = adminOverdueLogin.body.data.accessToken;

    // Create OVERDUE rule reminder and run scheduler twice
    const remRes = await request(app)
      .post('/api/v1/reminders')
      .set('Authorization', `Bearer ${adminOverdueToken}`)
      .send({
        kind: 'RULE',
        ruleType: 'OVERDUE',
        title: 'Overdue Task',
        message: 'Please complete overdue task',
        repeat: 'DAILY',
        startAt: new Date(dayAfter.getTime() - 60000).toISOString(),
        sound: true,
      });
    expect(remRes.status).toBe(201);

    const workHourRun = new Date(getIstDayBounds(dayAfter).startOfDay.getTime() + 13 * 60 * 60 * 1000);
    await processDueReminders(workHourRun);
    await processDueReminders(workHourRun); // second tick sends nothing

    const notifCount = await Notification.countDocuments({});
    expect(notifCount).toBe(2); // exactly 1 per engineer

    // Engineer reads notification via API
    const eng1Notifs = await request(app)
      .get('/api/v1/notifications?unread=true')
      .set('Authorization', `Bearer ${eng1OverdueToken}`);
    expect(eng1Notifs.body.data.notifications).toHaveLength(1);
    const notifId = eng1Notifs.body.data.notifications[0].id;

    const readRes = await request(app)
      .patch(`/api/v1/notifications/${notifId}/read`)
      .set('Authorization', `Bearer ${eng1OverdueToken}`);
    expect(readRes.status).toBe(200);

    jest.useRealTimers();

    // 7. Lead completes task -> counts drop & appears in history
    await request(app)
      .post(`/api/v1/engineer/jobs/${taskId}/start`)
      .set('Authorization', `Bearer ${eng1.token}`);
    await request(app)
      .post(`/api/v1/engineer/jobs/${taskId}/complete`)
      .set('Authorization', `Bearer ${eng1.token}`)
      .send({ workSummary: 'Installed all 4 CCTV cameras and tested NVR', actualMinutes: 90 });

    const finalCounts = await request(app)
      .get('/api/v1/engineer/tasks/counts')
      .set('Authorization', `Bearer ${eng1.token}`);
    expect(finalCounts.body.data.counts.pending).toBe(0);

    const hist = await request(app)
      .get('/api/v1/engineer/tasks/history')
      .set('Authorization', `Bearer ${eng1.token}`);
    expect(hist.body.meta.total).toBe(1);
  });
});
