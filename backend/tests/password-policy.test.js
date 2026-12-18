const test = require('node:test');
const assert = require('node:assert/strict');
const { PASSWORD_POLICY_MESSAGE, passwordPolicyError } = require('../server/services/password-policy');

test('password policy requires length, mixed case, a number, and a special character', () => {
  for (const password of [
    '',
    'Ab1!',
    'abcdefgh1!',
    'ABCDEFGH1!',
    'Abcdefgh!',
    'Abcdefgh1'
  ]) {
    assert.equal(passwordPolicyError(password), PASSWORD_POLICY_MESSAGE);
  }

  assert.equal(passwordPolicyError('Abcdef1!'), null);
});

test('password policy enforces the bcrypt UTF-8 byte limit', () => {
  assert.equal(passwordPolicyError(`Abcdef1!${'x'.repeat(64)}`), null);
  assert.equal(passwordPolicyError(`Abcdef1!${'x'.repeat(65)}`), PASSWORD_POLICY_MESSAGE);
  assert.equal(passwordPolicyError(`Abcdef1!${'é'.repeat(32)}`), null);
  assert.equal(passwordPolicyError(`Abcdef1!${'é'.repeat(33)}`), PASSWORD_POLICY_MESSAGE);
});
