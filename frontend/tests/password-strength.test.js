const test = require('node:test');
const assert = require('node:assert/strict');
const PasswordStrength = require('../js/password-strength.js');

test('password strength keeps the indicator red when empty or below minimum length', () => {
  assert.deepEqual(PasswordStrength.evaluate('').score, 0);
  assert.equal(PasswordStrength.evaluate('').color, 'red');
  assert.equal(PasswordStrength.evaluate('Ab1!xyz').requirements[0].met, false);
  assert.equal(PasswordStrength.isValid('Ab1!xyz'), false);
});

test('password strength reports each character requirement and letters-only or numeric passwords', () => {
  const lettersOnly = PasswordStrength.evaluate('abcdefgh');
  const numbersOnly = PasswordStrength.evaluate('12345678');

  assert.equal(lettersOnly.requirements.find(item => item.id === 'lowercase').met, true);
  assert.equal(lettersOnly.requirements.find(item => item.id === 'uppercase').met, false);
  assert.equal(lettersOnly.requirements.find(item => item.id === 'number').met, false);
  assert.equal(lettersOnly.requirements.find(item => item.id === 'special').met, false);
  assert.equal(numbersOnly.requirements.find(item => item.id === 'number').met, true);
  assert.equal(numbersOnly.color, 'amber');
});

test('password strength becomes green only when all policy requirements are met', () => {
  const result = PasswordStrength.evaluate('Aa1!bcde');
  assert.equal(result.score, 100);
  assert.equal(result.color, 'green');
  assert.equal(PasswordStrength.isValid('Aa1!bcde'), true);

  const oneMissing = PasswordStrength.evaluate('abcdefgh1!');
  assert.equal(oneMissing.score, 75);
  assert.equal(oneMissing.color, 'yellow');
  assert.equal(PasswordStrength.isValid('abcdefgh1!'), false);
});

test('password strength colors match the required score boundaries', () => {
  const boundaries = [
    [0, 'red'], [25, 'red'], [26, 'amber'], [50, 'amber'],
    [51, 'yellow'], [75, 'yellow'], [76, 'green'], [100, 'green']
  ];

  for (const [score, color] of boundaries) {
    assert.equal(PasswordStrength.colorForScore(score), color);
  }
});

test('password strength enforces the 72-byte backend limit', () => {
  const withinLimit = `Aa1!bcde${'x'.repeat(64)}`;
  const overLimit = `Aa1!bcde${'x'.repeat(65)}`;
  const multibyteWithinLimit = `Aa1!${'é'.repeat(34)}`;
  const multibyteOverLimit = `Aa1!${'é'.repeat(35)}`;

  assert.equal(PasswordStrength.isValid(withinLimit), true);
  assert.equal(PasswordStrength.evaluate(overLimit).withinByteLimit, false);
  assert.equal(PasswordStrength.isValid(overLimit), false);
  assert.equal(PasswordStrength.isValid(multibyteWithinLimit), true);
  assert.equal(PasswordStrength.isValid(multibyteOverLimit), false);
});
