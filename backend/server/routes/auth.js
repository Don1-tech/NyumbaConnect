const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuid } = require('uuid');
const { OAuth2Client } = require('google-auth-library');
const { query, withTransaction } = require('../db');
const { signToken, signRefreshToken, authRequired, publicUser, hasActiveSubscription, JWT_SECRET } = require('../middleware/auth');
const jwt = require('jsonwebtoken');
const { resolveLocation } = require('../services/locations');
const { emailAdapter } = require('../services/notifications');
const { PASSWORD_POLICY_MESSAGE, passwordPolicyError } = require('../services/password-policy');
const { authenticateCredentials } = require('../services/login-authentication');

const router = express.Router();
const EMAIL_VERIFICATION_REQUIRED = process.env.EMAIL_VERIFICATION_REQUIRED !== 'false';

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

function hashToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

async function storeRefreshToken(userId, token, client = null) {
  const decoded = jwt.decode(token);
  if (!decoded?.exp) throw new Error('Refresh token expiration is missing');
  const execute = client ? client.query.bind(client) : query;
  await execute(
    'INSERT INTO refresh_tokens(id,user_id,token_hash,expires_at) VALUES($1,$2,$3,to_timestamp($4))',
    [uuid(), userId, hashToken(token), decoded.exp]
  );
}

async function createSession(user) {
  const refreshToken = signRefreshToken(user);
  await storeRefreshToken(user.id, refreshToken);
  return { user: publicUser(user), accessToken: signToken(user), refreshToken };
}

function setRefreshCookie(res, refreshToken) {
  res.cookie('pc_refresh_token', refreshToken, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    path: '/api/auth',
    maxAge: 30 * 24 * 60 * 60 * 1000
  });
}

function readRefreshToken(req) {
  const cookie = String(req.headers.cookie || '').split(';').map(value => value.trim()).find(value => value.startsWith('pc_refresh_token='));
  if (cookie) {
    try { return decodeURIComponent(cookie.slice(cookie.indexOf('=') + 1)); } catch {}
  }
  return req.body?.refreshToken;
}

function appUrl(req, path) {
  const base = String(process.env.PUBLIC_URL || `${req.protocol}://${req.get('host')}`).replace(/\/+$/, '');
  return `${base}${path}`;
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, character => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
  })[character]);
}

async function createEmailToken(client, table, userId, lifetime) {
  if (!['email_verification_tokens', 'password_reset_tokens'].includes(table)) {
    throw new Error('Unsupported email token table');
  }

  await client.query(
    `UPDATE ${table} SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL`,
    [userId]
  );

  const token = crypto.randomBytes(32).toString('hex');
  await client.query(
    `INSERT INTO ${table}(id,user_id,token,expires_at)
     VALUES($1,$2,$3,NOW()+$4::interval)`,
    [uuid(), userId, hashToken(token), lifetime]
  );

  return token;
}

async function sendAccountEmail(req, user, token, type) {
  const isReset = type === 'reset';
  const path = isReset ? '/auth/reset-password.html' : '/auth/verify-email.html';
  const link = `${appUrl(req, path)}?token=${encodeURIComponent(token)}`;
  const action = isReset ? 'Reset your password' : 'Verify your email address';
  const subject = isReset ? 'Reset your PropertyConnect password' : 'Verify your PropertyConnect email';
  const expiry = isReset ? '1 hour' : '24 hours';

  const text = [
    `Hello ${user.full_name || 'there'},`,
    '',
    isReset
      ? 'We received a request to reset your PropertyConnect password.'
      : 'Thank you for creating a PropertyConnect account. Please verify your email address.',
    '',
    `${action}: ${link}`,
    '',
    `This link expires in ${expiry}.`,
    isReset ? 'If you did not request this reset, you can ignore this email.' : 'If you did not create this account, you can ignore this email.',
    '',
    'PropertyConnect'
  ].join('\n');

  const html = `
    <div style="font-family:Arial,sans-serif;max-width:600px;margin:0 auto;padding:28px;color:#243047">
      <h2 style="margin-bottom:16px">PropertyConnect</h2>
      <p>Hello ${escapeHtml(user.full_name || 'there')},</p>
      <p>${isReset
        ? 'We received a request to reset your PropertyConnect password.'
        : 'Thank you for creating a PropertyConnect account. Please verify your email address.'}</p>
      <p style="margin:28px 0">
        <a href="${escapeHtml(link)}"
           style="display:inline-block;padding:13px 22px;background:#2563a6;color:#fff;text-decoration:none;border-radius:6px">
          ${action}
        </a>
      </p>
      <p>This link expires in ${expiry}.</p>
      <p>${isReset
        ? 'If you did not request this reset, you can ignore this email.'
        : 'If you did not create this account, you can ignore this email.'}</p>
      <p style="margin-top:30px">PropertyConnect</p>
    </div>`;

  return emailAdapter({ to: user.email, subject, text, html });
}

router.post('/register', async (req, res, next) => {
  try {
    const b = req.body || {};
    let googleProfile = null;

    if (b.googleCredential) {
      const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
      if (!clientId) {
        return res.status(503).json({ error: { code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured' } });
      }

      try {
        const ticket = await new OAuth2Client(clientId).verifyIdToken({
          idToken: b.googleCredential,
          audience: clientId
        });
        const payload = ticket.getPayload();

        if (!payload?.sub || !payload.email || payload.email_verified !== true) {
          return res.status(401).json({ error: { code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Google must verify the email address' } });
        }

        googleProfile = {
          subject: payload.sub,
          email: payload.email.toLowerCase(),
          fullName: payload.name || payload.email
        };
      } catch {
        return res.status(401).json({ error: { code: 'INVALID_GOOGLE_CREDENTIAL', message: 'Google could not verify this credential' } });
      }
    }

    if (!['landlord', 'seeker'].includes(b.role)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a valid account type' } });
    }
    if (b.role === 'landlord' && !['individual', 'owner', 'agent'].includes(b.accountType)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a valid landlord account type' } });
    }
    const role = b.role;
    const fullName = googleProfile?.fullName || b.fullName;
    const email = googleProfile?.email || b.email;

    if (typeof fullName !== 'string' || fullName.trim().length < 2 || fullName.trim().length > 120 ||
        typeof email !== 'string' || (!googleProfile && typeof b.password !== 'string')) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name, email and password are required' } });
    }
    if (b.termsAccepted !== true) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Accept the Terms and Privacy Policy to create an account' } });
    }
    if (email.length > 254) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email address is too long' } });
    }
    if (!validateEmail(email)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid email address' } });
    }
    if (typeof b.phone !== 'string' || !/^[+()\d\s-]{7,20}$/.test(b.phone)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid phone number' } });
    }
    if (!googleProfile && passwordPolicyError(b.password)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: PASSWORD_POLICY_MESSAGE } });
    }
    if (!googleProfile && b.password !== b.confirmPassword) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Passwords do not match' } });
    }
    if (role === 'seeker' &&
        (typeof b.preferredLocation !== 'string' || !b.preferredLocation.trim() || b.preferredLocation.trim().length > 200 ||
         !['rent', 'buy', 'both'].includes(b.propertyInterest))) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Provide a preferred location and valid property interest' } });
    }
    if (role === 'landlord' && b.accountType === 'agent' && !String(b.businessName || '').trim()) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Business name is required for property agents' } });
    }
    if (role === 'landlord' && String(b.businessName || '').trim().length > 120) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Business name cannot exceed 120 characters' } });
    }

    const location = resolveLocation(b.countyCode, b.subCountyId);
    if (location.error || !location.subCounty) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: location.error || 'Select a sub-county' } });
    }

    let identityHash = null;

    if (role === 'landlord') {
      if (typeof b.residentialAddress !== 'string' || !b.residentialAddress.trim() ||
          typeof b.identityNumber !== 'string' || !b.identityNumber.trim() ||
          !['national_id', 'passport'].includes(b.identityType)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Residential address and identity details are required' } });
      }
      if (!process.env.LANDLORD_ID_HMAC_KEY || process.env.LANDLORD_ID_HMAC_KEY.length < 32) {
        return res.status(503).json({ error: { code: 'IDENTITY_DEDUP_NOT_CONFIGURED', message: 'Landlord identity verification is not configured' } });
      }

      const normalized = String(b.identityNumber).normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
      if (!/^[A-Z0-9]{5,24}$/.test(normalized)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Identity number format is invalid' } });
      }

      identityHash = crypto.createHmac('sha256', process.env.LANDLORD_ID_HMAC_KEY).update(normalized).digest('hex');
    }

    const registeredEmail = email.trim().toLowerCase();
    const id = uuid();
    const passwordHash = await bcrypt.hash(
      googleProfile ? crypto.randomBytes(48).toString('base64url') : b.password,
      12
    );

    const registration = await withTransaction(async client => {
      const existing = await client.query(
        'SELECT id FROM users WHERE LOWER(email)=LOWER($1)',
        [registeredEmail]
      );

      if (existing.rows[0]) {
        const error = new Error('Email already registered');
        error.status = 409;
        error.code = 'VALIDATION_ERROR';
        throw error;
      }

      if (identityHash) {
        const duplicate = await client.query(
          'SELECT id FROM users WHERE identity_hash=$1',
          [identityHash]
        );
        if (duplicate.rows[0]) {
          const error = new Error('This identity is already associated with a landlord account');
          error.status = 409;
          error.code = 'DUPLICATE_IDENTITY';
          throw error;
        }
      }

      const result = await client.query(`
        INSERT INTO users (
          id,full_name,email,phone,password_hash,role,account_type,business_name,location,
          county_code,subcounty_id,preferred_location,property_interest,identity_type,identity_hash,
          landlord_verification_status,residential_address,google_sub,email_verified,verified
        )
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,false)
        RETURNING *`,
        [
          id, fullName.trim(), registeredEmail, b.phone.trim(), passwordHash, role,
          role === 'landlord' ? b.accountType : null,
          role === 'landlord' ? String(b.businessName || '').trim() || null : null,
          role === 'seeker' ? b.preferredLocation : `${location.county.name}, ${location.subCounty.name}`,
          location.county.code, location.subCounty.id,
          role === 'seeker' ? b.preferredLocation : null,
          role === 'seeker' ? b.propertyInterest : null,
          role === 'landlord' ? b.identityType : null,
          identityHash,
          role === 'landlord' ? 'pending' : 'not_started',
          role === 'landlord' ? b.residentialAddress.trim() : null,
          googleProfile?.subject || null,
          !!googleProfile
        ]
      );

      const user = result.rows[0];
      const verificationToken = (!EMAIL_VERIFICATION_REQUIRED || user.email_verified)
        ? null
        : await createEmailToken(client, 'email_verification_tokens', user.id, '24 hours');
      return { user, verificationToken };
    });

    let emailSent = false;
    const verificationRequired = EMAIL_VERIFICATION_REQUIRED && !registration.user.email_verified;
    if (verificationRequired) {
      try {
        const delivery = await sendAccountEmail(req, registration.user, registration.verificationToken, 'verify');
        emailSent = delivery.delivered === true;
      } catch (emailError) {
        console.error('Registration verification email failed:', emailError.message);
      }
    }
    return res.status(201).json({
      user: publicUser(registration.user),
      verificationRequired,
      emailSent
    });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code || 'VALIDATION_ERROR', message: error.message }
      });
    }
    if (error.code === '23505' && error.constraint === 'idx_users_email_lower') {
      return res.status(409).json({ error: { code: 'EMAIL_ALREADY_REGISTERED', message: 'An account already uses this email address' } });
    }
    if (error.code === '23505' && error.constraint === 'idx_users_identity_hash') {
      return res.status(409).json({ error: { code: 'DUPLICATE_IDENTITY', message: 'This identity is already associated with a landlord account' } });
    }
    next(error);
  }
});

router.post('/resend-verification', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (validateEmail(email)) {
      const found = await query(
        'SELECT id,full_name,email,email_verified FROM users WHERE LOWER(email)=LOWER($1)',
        [email]
      );

      if (found.rows[0] && !found.rows[0].email_verified) {
        const user = found.rows[0];
        const token = await withTransaction(client =>
          createEmailToken(client, 'email_verification_tokens', user.id, '24 hours')
        );

        try {
          await sendAccountEmail(req, user, token, 'verify');
        } catch (emailError) {
          console.error('Resend verification email failed:', emailError.message);
        }
      }
    }

    res.json({ message: 'If the account exists and needs verification, a new verification email has been requested.' });
  } catch (error) {
    next(error);
  }
});

router.post('/login', async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    if (typeof email !== 'string' || typeof password !== 'string' || !email.trim() || !password) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email and password required' } });
    }

    if (!validateEmail(email.trim())) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid email address' } });
    }
    const result = await query('SELECT * FROM users WHERE LOWER(email)=LOWER($1)', [email.trim().toLowerCase()]);
    const user = result.rows[0];

    const authentication = await authenticateCredentials(user, password);
    if (authentication === 'invalid') {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } });
    }
    if (authentication === 'verification-required') {
      return res.status(403).json({
        error: {
          code: 'EMAIL_VERIFICATION_REQUIRED',
          message: 'Verify your email address before signing in'
        }
      });
    }

    const session = await createSession(user);
    setRefreshCookie(res, session.refreshToken);
    res.json(session);
  } catch (error) {
    next(error);
  }
});

router.post('/logout', authRequired, async (req, res, next) => {
  try {
    await query(
      'UPDATE users SET token_version=token_version+1,updated_at=NOW() WHERE id=$1',
      [req.user.id]
    );
    await query('UPDATE refresh_tokens SET revoked_at=NOW() WHERE user_id=$1 AND revoked_at IS NULL', [req.user.id]);
    res.clearCookie('pc_refresh_token', { httpOnly: true, sameSite: 'lax', path: '/api/auth' });
    res.json({ ok: true });
  } catch (error) {
    next(error);
  }
});

router.post('/refresh', async (req, res, next) => {
  try {
    const refreshToken = readRefreshToken(req);
    if (!refreshToken) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Refresh token required' } });
    let payload;
    try {
      payload = jwt.verify(refreshToken, JWT_SECRET);
    } catch {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired refresh token' } });
    }
    if (payload.type !== 'refresh') return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid refresh token' } });
    const session = await withTransaction(async client => {
      const stored = await client.query(
        `SELECT id FROM refresh_tokens
         WHERE user_id=$1 AND token_hash=$2 AND revoked_at IS NULL AND expires_at>NOW()
         FOR UPDATE`,
        [payload.sub, hashToken(refreshToken)]
      );
      if (!stored.rows[0]) return null;
      const result = await client.query('SELECT * FROM users WHERE id=$1 FOR UPDATE', [payload.sub]);
      const user = result.rows[0];
      if (!user || user.suspended || payload.ver !== (user.token_version || 0)) return null;
      await client.query('UPDATE refresh_tokens SET revoked_at=NOW() WHERE id=$1', [stored.rows[0].id]);
      const replacement = signRefreshToken(user);
      await storeRefreshToken(user.id, replacement, client);
      return { user: publicUser(user), accessToken: signToken(user), refreshToken: replacement };
    });
    if (!session) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired refresh token' } });
    res.json(session);
  } catch (error) {
    next(error);
  }
});

router.get('/me', authRequired, async (req, res, next) => {
  try {
    const sub = await hasActiveSubscription(req.user.id);
    res.json({
      user: publicUser(req.user),
      subscription: sub ? { id: sub.id, status: sub.status, expiresAt: sub.expires_at } : null
    });
  } catch (error) {
    next(error);
  }
});

router.post('/forgot-password', async (req, res, next) => {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();

    if (validateEmail(email)) {
      const found = await query(
        'SELECT id,full_name,email FROM users WHERE LOWER(email)=LOWER($1)',
        [email]
      );

      if (found.rows[0]) {
        const user = found.rows[0];
        const token = await withTransaction(client =>
          createEmailToken(client, 'password_reset_tokens', user.id, '1 hour')
        );

        try {
          await sendAccountEmail(req, user, token, 'reset');
        } catch (emailError) {
          console.error('Password reset email failed:', emailError.message);
        }
      }
    }

    res.json({ message: 'If an account exists, a password reset link has been sent.' });
  } catch (error) {
    next(error);
  }
});

router.post('/reset-password', async (req, res, next) => {
  try {
    const { token, password } = req.body || {};

    if (!token || passwordPolicyError(password)) {
      return res.status(400).json({
        error: {
          code: 'VALIDATION_ERROR',
          message: !token ? 'Valid token required' : PASSWORD_POLICY_MESSAGE
        }
      });
    }

    await withTransaction(async client => {
      const row = await client.query(
        `SELECT * FROM password_reset_tokens
         WHERE token=$1 AND used_at IS NULL AND expires_at>NOW()
         FOR UPDATE`,
        [hashToken(token)]
      );

      if (!row.rows[0]) {
        const error = new Error('Invalid or expired reset token');
        error.status = 400;
        error.code = 'VALIDATION_ERROR';
        throw error;
      }

      const passwordHash = await bcrypt.hash(password, 12);
      const userId = row.rows[0].user_id;

      await client.query(
        'UPDATE users SET password_hash=$1,token_version=token_version+1,updated_at=NOW() WHERE id=$2',
        [passwordHash, userId]
      );
      await client.query(
        'UPDATE password_reset_tokens SET used_at=NOW() WHERE user_id=$1 AND used_at IS NULL',
        [userId]
      );
    });

    res.json({ message: 'Password updated successfully' });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message }
      });
    }
    next(error);
  }
});

router.post('/verify-email', async (req, res, next) => {
  try {
    const token = req.body?.token;

    if (!token) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Token required' } });
    }

    await withTransaction(async client => {
      const row = await client.query(
        `SELECT * FROM email_verification_tokens
         WHERE token=$1 AND used_at IS NULL AND expires_at>NOW()
         FOR UPDATE`,
        [hashToken(token)]
      );

      if (!row.rows[0]) {
        const error = new Error('Invalid or expired verification token');
        error.status = 400;
        error.code = 'VALIDATION_ERROR';
        throw error;
      }

      await client.query(
        'UPDATE users SET email_verified=true,updated_at=NOW() WHERE id=$1',
        [row.rows[0].user_id]
      );
      await client.query(
        'UPDATE email_verification_tokens SET used_at=NOW() WHERE id=$1',
        [row.rows[0].id]
      );
    });

    res.json({ message: 'Email verified successfully' });
  } catch (error) {
    if (error.status) {
      return res.status(error.status).json({
        error: { code: error.code, message: error.message }
      });

    }
    next(error);
  }
});

router.post('/verify-phone', authRequired, async (req, res) => {
  res.status(503).json({ error: { code: 'PHONE_PROVIDER_NOT_CONFIGURED', message: 'Phone verification is not configured' } });
});

router.get('/google/config', (_req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  res.json({ enabled: !!clientId, clientId: clientId || null });
});

router.post('/google/login', async (req, res, next) => {
  try {
    const credential = req.body?.credential;
    const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();

    if (!clientId) {
      return res.status(503).json({ error: { code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured' } });
    }
    if (!credential) {
      return res.status(400).json({ error: { code: 'GOOGLE_CREDENTIAL_REQUIRED', message: 'A Google credential is required' } });
    }

    const ticket = await new OAuth2Client(clientId).verifyIdToken({
      idToken: credential,
      audience: clientId
    });
    const payload = ticket.getPayload();

    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return res.status(401).json({ error: { code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Google must verify the email address' } });
    }

    const found = await query('SELECT * FROM users WHERE google_sub=$1', [payload.sub]);
    const user = found.rows[0];

    if (!user) {
      const existing = await query(
        'SELECT id FROM users WHERE LOWER(email)=LOWER($1)',
        [payload.email.toLowerCase()]
      );
      if (existing.rows[0]) {
        return res.status(409).json({ error: { code: 'GOOGLE_ACCOUNT_LINK_REQUIRED', message: 'An account already uses this email' } });
      }
      return res.status(404).json({ error: { code: 'GOOGLE_REGISTRATION_REQUIRED', message: 'Create an account before linking Google' } });
    }

    if (user.suspended) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Account suspended' } });
    }

    const session = await createSession(user);
    setRefreshCookie(res, session.refreshToken);
    res.json(session);
  } catch (error) {
    if (error.message?.includes('Wrong recipient') || error.message?.includes('Invalid')) {
      return res.status(401).json({ error: { code: 'INVALID_GOOGLE_CREDENTIAL', message: 'Google could not verify this credential' } });
    }
    next(error);
  }
});

module.exports = router;
