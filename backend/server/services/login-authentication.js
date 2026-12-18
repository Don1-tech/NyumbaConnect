const bcrypt = require('bcryptjs');

async function authenticateCredentials(user, password) {
  if (!user || typeof user.password_hash !== 'string') {
    return 'invalid';
  }

  const passwordMatches = await bcrypt.compare(password, user.password_hash);
  if (!passwordMatches || user.suspended) {
    return 'invalid';
  }

  return user.email_verified === true ? 'authenticated' : 'verification-required';
}

module.exports = { authenticateCredentials };
