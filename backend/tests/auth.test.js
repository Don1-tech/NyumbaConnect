const test = require('node:test');
const assert = require('node:assert/strict');
const request = require('supertest');

process.env.NODE_ENV = 'test';
process.env.JWT_SECRET = 'test-secret-that-is-at-least-32-characters';
process.env.LANDLORD_ID_HMAC_KEY = 'test-hmac-key-that-is-at-least-32-characters';
delete process.env.DATABASE_URL;
delete process.env.GOOGLE_CLIENT_ID;

const app = require('../server/index');

for (const prefix of ['/api', '/v1']) {
  test(`${prefix} login validates missing credentials before database access`, async () => {
    const response = await request(app).post(`${prefix}/auth/login`).send({});
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  test(`${prefix} login rejects malformed email before database access`, async () => {
    const response = await request(app)
      .post(`${prefix}/auth/login`)
      .send({ email: 'not-an-email', password: 'not-a-real-password' });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  test(`${prefix} public registration rejects administrator role`, async () => {
    const response = await request(app)
      .post(`${prefix}/auth/register`)
      .send({ role: 'admin' });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
  });

  test(`${prefix} public registration requires acceptance of terms`, async () => {
    const response = await request(app)
      .post(`${prefix}/auth/register`)
      .send({
        fullName: 'Safe Test User',
        email: 'person@example.com',
        phone: '+254712345678',
        password: 'safe-test-password',
        confirmPassword: 'safe-test-password',
        role: 'seeker'
      });
    assert.equal(response.status, 400);
    assert.equal(response.body.error.code, 'VALIDATION_ERROR');
    assert.match(response.body.error.message, /Terms/);
  });

  test(`${prefix} registration and password reset enforce the shared password policy`, async () => {
    const registration = await request(app)
      .post(`${prefix}/auth/register`)
      .send({
        fullName: 'Safe Test User',
        email: 'person@example.com',
        phone: '+254712345678',
        password: 'abcdefgh1!',
        confirmPassword: 'abcdefgh1!',
        role: 'seeker',
        termsAccepted: true
      });
    const reset = await request(app)
      .post(`${prefix}/auth/reset-password`)
      .send({ token: 'not-a-real-token', password: 'abcdefgh1!' });

    assert.equal(registration.status, 400);
    assert.equal(reset.status, 400);
    assert.match(registration.body.error.message, /uppercase letter/i);
    assert.equal(reset.body.error.message, registration.body.error.message);
  });

  test(`${prefix} refresh rejects missing and invalid tokens`, async () => {
    const missing = await request(app).post(`${prefix}/auth/refresh`).send({});
    const invalid = await request(app).post(`${prefix}/auth/refresh`).send({ refreshToken: 'invalid' });
    assert.equal(missing.status, 400);
    assert.equal(invalid.status, 401);
  });

  test(`${prefix} password recovery and verification validate input without database access`, async () => {
    const forgot = await request(app).post(`${prefix}/auth/forgot-password`).send({ email: 'not-an-email' });
    const resend = await request(app).post(`${prefix}/auth/resend-verification`).send({ email: 'not-an-email' });
    const reset = await request(app).post(`${prefix}/auth/reset-password`).send({});
    const verifyEmail = await request(app).post(`${prefix}/auth/verify-email`).send({});
    const verifyPhone = await request(app).post(`${prefix}/auth/verify-phone`).send({});
    assert.equal(forgot.status, 200);
    assert.equal(resend.status, 200);
    assert.match(resend.body.message, /requested/i);
    assert.equal(reset.status, 400);
    assert.equal(verifyEmail.status, 400);
    assert.equal(verifyPhone.status, 401);
  });

  test(`${prefix} auth session and logout require a token`, async () => {
    const current = await request(app).get(`${prefix}/auth/me`);
    const logout = await request(app).post(`${prefix}/auth/logout`).send({});
    assert.equal(current.status, 401);
    assert.equal(logout.status, 401);
  });

  test(`${prefix} public property search reports unavailable database without leaking details`, async () => {
    const response = await request(app).get(`${prefix}/properties`);
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(response.body), /DATABASE_URL|password|stack/i);
  });

  test(`${prefix} Google configuration and login fail closed when OAuth is not configured`, async () => {
    const config = await request(app).get(`${prefix}/auth/google/config`);
    const login = await request(app)
      .post(`${prefix}/auth/google/login`)
      .send({ credential: 'not-a-real-credential' });
    assert.equal(config.status, 200);
    assert.equal(config.body.enabled, false);
    assert.equal(config.body.clientId, null);
    assert.equal(login.status, 503);
    assert.equal(login.body.error.code, 'GOOGLE_NOT_CONFIGURED');
  });
}

for (const prefix of ['/api', '/v1']) {
  test(`${prefix} login reports unavailable database without hiding it as a server error`, async () => {
    const response = await request(app)
      .post(`${prefix}/auth/login`)
      .send({ email: 'person@example.com', password: 'safe-test-password' });
    assert.equal(response.status, 503);
    assert.equal(response.body.error.code, 'DATABASE_UNAVAILABLE');
    assert.doesNotMatch(JSON.stringify(response.body), /DATABASE_URL|password|stack/i);
  });
}

for (const prefix of ['/api', '/v1']) {
  for (const route of [
    '/users/me',
    '/dashboard/seeker',
    '/dashboard/landlord',
    '/dashboard/admin',
    '/favourites',
    '/notifications',
    '/enquiries',
    '/subscriptions/me',
    '/subscriptions/payments/history'
  ]) {
    test(`${prefix}${route} requires an authenticated session`, async () => {
      const response = await request(app).get(`${prefix}${route}`);
      assert.equal(response.status, 401);
      assert.equal(response.body.error.code, 'UNAUTHORIZED');
    });
  }
}
