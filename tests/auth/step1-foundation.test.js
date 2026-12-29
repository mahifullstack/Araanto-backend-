const express = require('express');
const requestId = require('../../middlewares/requestId');
const notFound = require('../../middlewares/notFound');
const errorHandler = require('../../middlewares/errorHandler');
const healthRoutes = require('../../routes/health.routes');
const AppError = require('../../utils/AppError');
const { validateEnv } = require('../../config/env');
const { redactSensitive } = require('../../config/logger');
const { ERROR_CODES } = require('../../config/constants');
const request = require('supertest');

describe('Step 1: Env validation, envelope shape, error handler, logger', () => {
  const validBaseEnv = {
    NODE_ENV: 'development',
    PORT: '5000',
    MONGO_URI: 'mongodb://127.0.0.1:27017/araanto',
    CLIENT_URLS: 'http://localhost:5173',
    JWT_ACCESS_SECRET: 'super-secret-jwt-key-at-least-32-chars',
    OTP_SECRET: 'super-secret-otp-key-at-least-32-chars',
    SMS_PROVIDER: 'console',
  };

  test('validateEnv throws when required variables are missing', () => {
    expect(() => validateEnv({})).toThrow(/Invalid environment configuration/);
  });

  test('validateEnv rejects example secrets and console SMS in production, and allows wildcard CORS', () => {
    expect(() =>
      validateEnv({
        ...validBaseEnv,
        NODE_ENV: 'production',
        JWT_ACCESS_SECRET: 'change-me-min-32-characters-long-000',
      })
    ).toThrow(/JWT_ACCESS_SECRET/);

    const prodWithWildcard = validateEnv({
      ...validBaseEnv,
      NODE_ENV: 'production',
      CLIENT_URLS: '*',
      SMS_PROVIDER: 'whatsapp',
      WA_OTP_BASE_URL: 'https://otp.nexallianceit.com',
      WA_OTP_APP_SLUG: 'araanto',
      WA_OTP_API_KEY: 'test-key',
    });
    expect(prodWithWildcard.clientUrls).toEqual(['*']);

    expect(() =>
      validateEnv({
        ...validBaseEnv,
        NODE_ENV: 'production',
        SMS_PROVIDER: 'console',
      })
    ).toThrow(/SMS_PROVIDER/);
  });

  test('success and error responses follow standard envelope shape with requestId', async () => {
    const app = express();
    app.use(requestId);
    app.use(express.json());
    app.use('/api/v1/health', healthRoutes);
    app.get('/boom', () => {
      throw new AppError('Bad input', 422, ERROR_CODES.VALIDATION_ERROR, [{ field: 'email' }]);
    });
    app.use(notFound);
    app.use(errorHandler);

    const healthRes = await request(app).get('/api/v1/health');
    expect(healthRes.status).toBe(200);
    expect(healthRes.body).toEqual({
      success: true,
      message: 'Service is healthy',
      data: { status: 'ok' },
    });
    expect(healthRes.headers['x-request-id']).toBeTruthy();

    const errRes = await request(app).get('/boom');
    expect(errRes.status).toBe(422);
    expect(errRes.body).toEqual({
      success: false,
      message: 'Bad input',
      error: {
        code: 'VALIDATION_ERROR',
        details: [{ field: 'email' }],
      },
      requestId: errRes.headers['x-request-id'],
    });

    const notFoundRes = await request(app).get('/unknown-route');
    expect(notFoundRes.status).toBe(404);
    expect(notFoundRes.body.success).toBe(false);
    expect(notFoundRes.body.error.code).toBe('NOT_FOUND');
  });

  test('logger redacts sensitive fields', () => {
    const redacted = redactSensitive({
      mobile: '+919876543210',
      password: 'Password1',
      otp: '123456',
      refreshToken: 'secret-token',
      nested: { authorization: 'Bearer abc' },
    });

    expect(redacted.mobile).toBe('+919876543210');
    expect(redacted.password).toBe('[REDACTED]');
    expect(redacted.otp).toBe('[REDACTED]');
    expect(redacted.refreshToken).toBe('[REDACTED]');
    expect(redacted.nested.authorization).toBe('[REDACTED]');
  });
});
