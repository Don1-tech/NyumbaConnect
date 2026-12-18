const test = require('node:test');
const assert = require('node:assert/strict');
const bcrypt = require('bcryptjs');
const { authenticateCredentials } = require('../server/services/login-authentication');

const password = 'Correct1!';
const passwordHash = bcrypt.hashSync(password, 4);

test('login authentication distinguishes valid, invalid, suspended, and unverified accounts', async () => {
  const user = { password_hash: passwordHash, suspended: false, email_verified: true };

  assert.equal(await authenticateCredentials(user, password), 'authenticated');
  assert.equal(await authenticateCredentials(user, 'wrong-password'), 'invalid');
  assert.equal(await authenticateCredentials({ ...user, suspended: true }, password), 'invalid');
  assert.equal(await authenticateCredentials({ ...user, email_verified: false }, password), 'verification-required');
  assert.equal(await authenticateCredentials(null, password), 'invalid');
});
