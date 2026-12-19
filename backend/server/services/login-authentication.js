const bcrypt = require('bcryptjs');

const EMAIL_VERIFICATION_REQUIRED = process.env.EMAIL_VERIFICATION_REQUIRED !== 'false';

async function authenticateCredentials(user, password) {
  if (!user || typeof user.password_hash !== 'string') {
    return 'invalid';
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches || user.suspended) {
    return 'invalid';
  }

  return !EMAIL_VERIFICATION_REQUIRED || user.email_verified === true ? 'authenticated' : 'verification-required';
}

module.exports = { authenticateCredentials };
