(function (root, createService) {
  const service = createService();
  if (typeof module === 'object' && module.exports) module.exports = service;
  root.PasswordStrength = service;
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  const passwordPolicyMessage =
    'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character; it cannot exceed 72 UTF-8 bytes';
  const rules = [
    { id: 'length', label: 'At least 8 characters', test: value => value.length >= 8 },
    { id: 'uppercase', label: 'An uppercase letter', test: value => /[A-Z]/.test(value) },
    { id: 'lowercase', label: 'A lowercase letter', test: value => /[a-z]/.test(value) },
    { id: 'number', label: 'A number', test: value => /\d/.test(value) },
    { id: 'special', label: 'A special character', test: value => /[^A-Za-z0-9\s]/.test(value) }
  ];

  function colorForScore(score) {
    if (score <= 25) return 'red';
    if (score <= 50) return 'amber';
    if (score <= 75) return 'yellow';
    return 'green';
  }

  function evaluate(password) {
    const value = typeof password === 'string' ? password : '';
    const requirements = rules.map(rule => ({
      id: rule.id,
      label: rule.label,
      met: rule.test(value)
    }));
    const withinByteLimit = new TextEncoder().encode(value).length <= 72;
    const metCount = requirements.filter(requirement => requirement.met).length;
    const score = metCount === rules.length && withinByteLimit
      ? 100
      : Math.min(75, metCount * 20);

    return {
      score,
      color: colorForScore(score),
      requirements,
      withinByteLimit
    };
  }

  function isValid(password) {
    const result = evaluate(password);
    return result.withinByteLimit && result.requirements.every(requirement => requirement.met);
  }

  return { colorForScore, evaluate, isValid, passwordPolicyMessage };
});
