const PASSWORD_POLICY_MESSAGE = 'Password must be at least 8 characters and include an uppercase letter, a lowercase letter, a number, and a special character; it cannot exceed 72 UTF-8 bytes';

function passwordPolicyError(password) {
  if (typeof password !== 'string') return PASSWORD_POLICY_MESSAGE;

  const valid =
    password.length >= 8 &&
    Buffer.byteLength(password, 'utf8') <= 72 &&
    /[A-Z]/.test(password) &&
    /[a-z]/.test(password) &&
    /\d/.test(password) &&
    /[^A-Za-z0-9\s]/.test(password);

  return valid ? null : PASSWORD_POLICY_MESSAGE;
}

module.exports = { PASSWORD_POLICY_MESSAGE, passwordPolicyError };
