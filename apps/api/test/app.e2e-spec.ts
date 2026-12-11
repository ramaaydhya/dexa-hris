import { INestApplication } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { configureHttpApp } from '../src/common/http/configure-app';
import { PrismaService } from '../src/prisma/prisma.service';

const PNG_1X1 = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
  'base64',
);

describe('DexaHRIS API (e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;

  beforeAll(async () => {
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    configureHttpApp(app);

    prisma = app.get(PrismaService);
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('GET /api/health returns standardized success envelope', async () => {
    const res = await request(app.getHttpServer()).get('/api/health').expect(200);
    expect(res.body.success).toBe(true);
    expect(res.body.message).toBe('OK');
    expect(res.body.data).toEqual({ status: 'ok', database: 'up' });
    expect(typeof res.body.timestamp).toBe('string');
  });

  it('returns standardized VALIDATION_ERROR envelope on invalid login input', async () => {
    const res = await request(app.getHttpServer())
      .post('/api/auth/login')
      .send({ email: 'not-an-email', password: '123' })
      .expect(400);

    expect(res.body.success).toBe(false);
    expect(res.body.error.statusCode).toBe(400);
    expect(res.body.error.code).toBe('VALIDATION_ERROR');
    expect(Array.isArray(res.body.error.details)).toBe(true);
    expect(res.body.path).toBe('/api/auth/login');
  });

  it('runs complete HR employee creation (auto password) -> employee login -> password change -> WFH clock-in & mandatory clock-out -> HR monitoring -> photo RBAC -> soft delete', async () => {
    const hrAgent = request.agent(app.getHttpServer());
    const empAgent = request.agent(app.getHttpServer());
    const otherEmpAgent = request.agent(app.getHttpServer());

    // 1. HR logs in
    const hrLogin = await hrAgent
      .post('/api/auth/login')
      .send({ email: 'hr@dexahris.local', password: 'Password123!' })
      .expect(200);
    expect(hrLogin.body.success).toBe(true);
    expect(hrLogin.body.data.user.role).toBe('HR_ADMIN');

    // 2. Fetch departments
    const deptsRes = await hrAgent.get('/api/departments').expect(200);
    expect(deptsRes.body.success).toBe(true);
    expect(deptsRes.body.data.length).toBeGreaterThan(0);
    const deptId = deptsRes.body.data[0].id;

    // 3. HR creates a new employee WITHOUT inputting password
    const uniqueSuffix = Date.now().toString().slice(-6);
    const createdEmail = `e2e.${uniqueSuffix}@dexahris.local`;
    const createEmpRes = await hrAgent
      .post('/api/employees')
      .send({
        employeeCode: `E2E-${uniqueSuffix}`,
        fullName: `E2E Tester ${uniqueSuffix}`,
        email: createdEmail,
        position: 'Software Tester',
        departmentId: deptId,
        role: 'EMPLOYEE',
        joinedAt: '2026-12-01',
      })
      .expect(201);

    const createdEmpId = createEmpRes.body.data.employee.id;
    const generatedPassword = createEmpRes.body.data.generatedPassword;
    expect(createEmpRes.body.success).toBe(true);
    expect(typeof generatedPassword).toBe('string');
    expect(generatedPassword.length).toBeGreaterThanOrEqual(8);
    expect(createEmpRes.body.data.employee.mustChangePassword).toBe(true);

    try {
      // 4. New employee logs in with generated temporary password
      const empLogin = await empAgent
        .post('/api/auth/login')
        .send({ email: createdEmail, password: generatedPassword })
        .expect(200);
      expect(empLogin.body.data.user.mustChangePassword).toBe(true);

      // Employee cannot access HR-only endpoints -> standardized 403 error envelope
      const forbiddenRes = await empAgent.get('/api/employees').expect(403);
      expect(forbiddenRes.body.success).toBe(false);
      expect(forbiddenRes.body.error.code).toBe('FORBIDDEN');
      await empAgent.get('/api/attendances').expect(403);

      // 5. Employee changes their own password -> revokes session & clears cookies, requiring manual re-login
      const newPassword = 'MyNewSecurePassword123!';
      const changeRes = await empAgent
        .patch('/api/auth/change-password')
        .send({ currentPassword: generatedPassword, newPassword })
        .expect(200);
      expect(changeRes.body.success).toBe(true);
      expect(changeRes.body.data).toBeNull();

      // Session must be cleared until employee logs back in manually
      await empAgent.get('/api/auth/me').expect(401);

      const reloginRes = await empAgent
        .post('/api/auth/login')
        .send({ email: createdEmail, password: newPassword })
        .expect(200);
      expect(reloginRes.body.data.user.mustChangePassword).toBe(false);

      // 6. Clock-In requires photo
      const missingPhotoRes = await empAgent.post('/api/attendances/clock-in').expect(400);
      expect(missingPhotoRes.body.success).toBe(false);
      expect(missingPhotoRes.body.error.code).toBe('BAD_REQUEST');

      // Clock-In with valid PNG
      const clockInRes = await empAgent
        .post('/api/attendances/clock-in')
        .field('notes', 'Mulai WFH E2E')
        .attach('photo', PNG_1X1, { filename: 'in.png', contentType: 'image/png' })
        .expect(201);

      const attendanceId = clockInRes.body.data.id;
      expect(clockInRes.body.success).toBe(true);
      expect(clockInRes.body.data.status).toBe('CLOCKED_IN');

      // Duplicate Clock-In rejected
      const dupClockInRes = await empAgent
        .post('/api/attendances/clock-in')
        .attach('photo', PNG_1X1, { filename: 'in2.png', contentType: 'image/png' })
        .expect(409);
      expect(dupClockInRes.body.success).toBe(false);
      expect(dupClockInRes.body.error.code).toBe('CONFLICT');

      // 7. Mandatory Clock-Out requires photo
      await empAgent.post('/api/attendances/clock-out').expect(400);

      // Clock-Out with valid PNG
      const clockOutRes = await empAgent
        .post('/api/attendances/clock-out')
        .field('notes', 'Selesai WFH E2E')
        .attach('photo', PNG_1X1, { filename: 'out.png', contentType: 'image/png' })
        .expect(201);
      expect(clockOutRes.body.success).toBe(true);
      expect(clockOutRes.body.data.status).toBe('COMPLETED');
      expect(clockOutRes.body.data.clockOutPhotoUrl).toContain(
        `/api/attendances/${attendanceId}/photo/clock-out`,
      );

      // 8. Photo access RBAC: owner & HR can view binary stream, another employee gets 403 JSON envelope
      await empAgent.get(`/api/attendances/${attendanceId}/photo/clock-in`).expect(200);
      await hrAgent.get(`/api/attendances/${attendanceId}/photo/clock-out`).expect(200);

      await otherEmpAgent
        .post('/api/auth/login')
        .send({ email: 'budi@dexahris.local', password: 'Password123!' })
        .expect(200);
      const photoForbidden = await otherEmpAgent
        .get(`/api/attendances/${attendanceId}/photo/clock-in`)
        .expect(403);
      expect(photoForbidden.body.success).toBe(false);
      expect(photoForbidden.body.error.code).toBe('FORBIDDEN');

      // 9. HR soft-deletes employee -> login blocked, attendance still visible in HR monitoring (paginated envelope)
      const deleteRes = await hrAgent.delete(`/api/employees/${createdEmpId}`).expect(200);
      expect(deleteRes.body.success).toBe(true);
      expect(deleteRes.body.data).toBeNull();

      await request(app.getHttpServer())
        .post('/api/auth/login')
        .send({ email: createdEmail, password: newPassword })
        .expect(401);

      const hrMonitorRes = await hrAgent
        .get(`/api/attendances?search=E2E-${uniqueSuffix}`)
        .expect(200);
      expect(hrMonitorRes.body.success).toBe(true);
      expect(hrMonitorRes.body.data.length).toBe(1);
      expect(hrMonitorRes.body.data[0].id).toBe(attendanceId);
      expect(hrMonitorRes.body.meta).toEqual({
        page: 1,
        limit: 10,
        total: 1,
        totalPages: 1,
      });
    } finally {
      // Clean up test records
      await prisma.attendance.deleteMany({ where: { employeeId: createdEmpId } });
      await prisma.employee.delete({ where: { id: createdEmpId } }).catch(() => {});
    }
  });
});
