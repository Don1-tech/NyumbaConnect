const express = require('express');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuid } = require('uuid');
const { OAuth2Client } = require('google-auth-library');
const { getDb } = require('../db');
const { signToken, authRequired, publicUser, hasActiveSubscription } = require('../middleware/auth');
const { resolveLocation } = require('../services/locations');

const router = express.Router();
let googleClient;

function getGoogleClient() {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  if (!clientId) return null;
  if (!googleClient) googleClient = new OAuth2Client(clientId);
  return googleClient;
}

async function verifyGoogleCredential(credential) {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  const client = getGoogleClient();
  if (!clientId || !client) {
    return { error: { status: 503, code: 'GOOGLE_NOT_CONFIGURED', message: 'Google sign-in is not configured on this server.' } };
  }
  if (typeof credential !== 'string' || !credential.trim()) {
    return { error: { status: 400, code: 'GOOGLE_CREDENTIAL_REQUIRED', message: 'A Google sign-in credential is required.' } };
  }

  try {
    const ticket = await client.verifyIdToken({ idToken: credential, audience: clientId });
    const payload = ticket.getPayload();
    if (!payload?.sub || !payload.email || payload.email_verified !== true) {
      return { error: { status: 401, code: 'GOOGLE_EMAIL_UNVERIFIED', message: 'Google must verify the email address before continuing.' } };
    }
    return {
      profile: {
        subject: payload.sub,
        email: payload.email.toLowerCase().trim(),
        fullName: String(payload.name || payload.email).trim()
      }
    };
  } catch {
    return { error: { status: 401, code: 'INVALID_GOOGLE_CREDENTIAL', message: 'Google could not verify this sign-in. Please try again.' } };
  }
}

function validateEmail(email) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

router.get('/google/config', (_req, res) => {
  const clientId = String(process.env.GOOGLE_CLIENT_ID || '').trim();
  res.json({ enabled: !!clientId, clientId: clientId || null });
});

router.post('/google/login', async (req, res) => {
  try {
    const verified = await verifyGoogleCredential(req.body?.credential);
    if (verified.error) {
      const { status, code, message } = verified.error;
      return res.status(status).json({ error: { code, message } });
    }

    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE google_sub = ?').get(verified.profile.subject);
    if (user) {
      if (user.suspended) {
        return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Account suspended' } });
      }
      const accessToken = signToken(user);
      return res.json({ user: publicUser(user), accessToken });
    }

    const existingEmail = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(verified.profile.email);
    if (existingEmail) {
      return res.status(409).json({
        error: {
          code: 'GOOGLE_ACCOUNT_LINK_REQUIRED',
          message: 'An account already uses this email. Sign in with your password; Google will not link accounts automatically.'
        }
      });
    }
    return res.status(404).json({
      error: {
        code: 'GOOGLE_REGISTRATION_REQUIRED',
        message: 'No NyumbaConnect account is linked to this Google profile. Create an account and choose Continue with Google.'
      }
    });
  } catch (error) {
    console.error(error);
    return res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Google sign-in failed' } });
  }
});

router.post('/register', async (req, res) => {
  try {
    const {
      fullName, email, phone, password, confirmPassword, role, accountType, businessName,
      countyCode, subCountyId, preferredLocation, propertyInterest, residentialAddress,
      identityType, identityNumber, googleCredential
    } = req.body || {};
    let googleProfile = null;
    if (googleCredential) {
      const verified = await verifyGoogleCredential(googleCredential);
      if (verified.error) {
        const { status, code, message } = verified.error;
        return res.status(status).json({ error: { code, message } });
      }
      googleProfile = verified.profile;
    }

    const registrationName = googleProfile?.fullName || fullName;
    const registrationEmail = googleProfile?.email || email;
    if (!registrationName || !registrationEmail || (!googleProfile && !password)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Name, email and password are required' } });
    }
    if (!validateEmail(registrationEmail)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid email address' } });
    }
    if (!phone || !/^[+()\d\s-]{7,20}$/.test(phone)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid phone number' } });
    }
    if (!googleProfile && password.length < 8) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Password must be at least 8 characters' } });
    }
    if (!googleProfile && confirmPassword != null && password !== confirmPassword) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Passwords do not match' } });
    }
    const userRole = role === 'landlord' ? 'landlord' : 'seeker';
    if (role && !['landlord', 'seeker'].includes(role)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Role must be landlord or seeker' } });
    }
    const locationResult = resolveLocation(countyCode, subCountyId);
    if (locationResult.error || !locationResult.subCounty) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: locationResult.error || 'Select a sub-county' }
      });
    }
    if (userRole === 'seeker' && (!preferredLocation || !['rent', 'buy', 'both'].includes(propertyInterest))) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'Preferred location and property interest are required' }
      });
    }
    let identityHash = null;
    if (userRole === 'landlord') {
      if (!residentialAddress || !identityNumber || !['national_id', 'passport'].includes(identityType)) {
        return res.status(400).json({
          error: { code: 'VALIDATION_ERROR', message: 'Residential address and valid identity details are required' }
        });
      }
      if (!process.env.LANDLORD_ID_HMAC_KEY || process.env.LANDLORD_ID_HMAC_KEY.length < 32) {
        return res.status(503).json({
          error: { code: 'IDENTITY_DEDUP_NOT_CONFIGURED', message: 'Landlord identity verification is not configured' }
        });
      }
      const normalizedIdentity = String(identityNumber).normalize('NFKC').toUpperCase().replace(/[\s-]/g, '');
      if (!/^[A-Z0-9]{5,24}$/.test(normalizedIdentity)) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Identity number format is invalid' } });
      }
      identityHash = crypto.createHmac('sha256', process.env.LANDLORD_ID_HMAC_KEY)
        .update(normalizedIdentity)
        .digest('hex');
    }

    const db = getDb();
    const existing = db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(registrationEmail.trim());
    if (existing) {
      return res.status(409).json({ error: { code: 'VALIDATION_ERROR', message: 'An account with this email already exists' } });
    }
    if (googleProfile && db.prepare('SELECT id FROM users WHERE google_sub = ?').get(googleProfile.subject)) {
      return res.status(409).json({
        error: { code: 'GOOGLE_ACCOUNT_EXISTS', message: 'This Google profile already has a NyumbaConnect account. Sign in instead.' }
      });
    }
    if (identityHash && db.prepare('SELECT id FROM users WHERE identity_hash = ?').get(identityHash)) {
      return res.status(409).json({ error: { code: 'DUPLICATE_IDENTITY', message: 'This identity is already associated with a landlord account' } });
    }

    const id = uuid();
    const passwordHash = bcrypt.hashSync(
      googleProfile ? crypto.randomBytes(48).toString('base64url') : password,
      10
    );
    const now = new Date().toISOString();

    db.prepare(`
      INSERT INTO users (
        id, full_name, email, phone, password_hash, role, account_type, business_name, location,
        county_code, subcounty_id, preferred_location, property_interest, identity_type, identity_hash,
        google_sub, landlord_verification_status, residential_address, email_verified, verified, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)
    `).run(
      id,
      registrationName.trim(),
      registrationEmail.toLowerCase().trim(),
      phone || null,
      passwordHash,
      userRole,
      accountType || null,
      businessName || null,
      userRole === 'seeker' ? preferredLocation.trim() : `${locationResult.county.name}, ${locationResult.subCounty.name}`,
      locationResult.county.code,
      locationResult.subCounty.id,
      userRole === 'seeker' ? preferredLocation.trim() : null,
      userRole === 'seeker' ? propertyInterest : null,
      userRole === 'landlord' ? identityType : null,
      identityHash,
      googleProfile?.subject || null,
      userRole === 'landlord' ? 'pending' : 'not_started',
      userRole === 'landlord' ? residentialAddress.trim() : null,
      googleProfile ? 1 : 0,
      now,
      now
    );

    let token;
    if (!googleProfile) {
      token = uuid();
      db.prepare(`
        INSERT INTO email_verification_tokens (id, user_id, token, expires_at, created_at)
        VALUES (?, ?, ?, datetime('now', '+1 day'), datetime('now'))
      `).run(uuid(), id, token);
    }

    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    const accessToken = signToken(user);

    res.status(201).json({
      user: publicUser(user),
      accessToken,
      verificationToken: process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEV_EMAIL_VERIFICATION === 'true'
        ? token
        : undefined
    });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Registration failed' } });
  }
});

router.post('/login', (req, res) => {
  try {
    const { email, password } = req.body || {};
    if (!email || !password) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Email and password required' } });
    }
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim());
    if (!user || !bcrypt.compareSync(password, user.password_hash)) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid email or password' } });
    }
    if (!user.email_verified) {
      return res.status(403).json({ error: { code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address before signing in' } });
    }
    if (user.suspended) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Account suspended' } });
    }
    const accessToken = signToken(user);
    res.json({ user: publicUser(user), accessToken });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Login failed' } });
  }
});

router.post('/logout', authRequired, (req, res) => {
  getDb().prepare('UPDATE users SET token_version = token_version + 1 WHERE id = ?').run(req.user.id);
  res.json({ ok: true });
});

router.get('/me', authRequired, (req, res) => {
  const sub = hasActiveSubscription(req.user.id);
  res.json({
    user: publicUser(req.user),
    subscription: sub ? {
      id: sub.id,
      planId: sub.plan_id,
      status: sub.status,
      amountKes: sub.amount_kes,
      startedAt: sub.started_at,
      expiresAt: sub.expires_at,
      trialStartedAt: sub.trial_started_at,
      trialExpiresAt: sub.trial_expires_at
    } : null
  });
});

router.post('/forgot-password', (req, res) => {
  const { email } = req.body || {};
  const db = getDb();
  const user = email ? db.prepare('SELECT id FROM users WHERE LOWER(email) = LOWER(?)').get(email.trim()) : null;
  // Always return success to avoid email enumeration
  if (user) {
    const token = uuid();
    db.prepare(`
      INSERT INTO password_reset_tokens (id, user_id, token, expires_at, created_at)
      VALUES (?, ?, ?, datetime('now', '+1 hour'), datetime('now'))
    `).run(uuid(), user.id, token);
    // Never log reset tokens; delivery requires a configured email provider.
  }
  res.json({ message: 'If an account exists, a reset link has been sent' });
});

router.post('/reset-password', (req, res) => {
  const { token, password } = req.body || {};
  if (!token || !password || password.length < 8) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Valid token and password (min 8) required' } });
  }
  const db = getDb();
  const row = db.prepare(`
    SELECT * FROM password_reset_tokens
    WHERE token = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')
  `).get(token);
  if (!row) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid or expired reset token' } });
  }
  const hash = bcrypt.hashSync(password, 10);
  db.prepare(`
    UPDATE users SET password_hash = ?, token_version = token_version + 1, updated_at = datetime('now')
    WHERE id = ?
  `).run(hash, row.user_id);
  db.prepare(`
    UPDATE password_reset_tokens SET used_at = datetime('now')
    WHERE user_id = ? AND used_at IS NULL
  `).run(row.user_id);
  db.prepare('UPDATE password_reset_tokens SET used_at = datetime(\'now\') WHERE id = ?').run(row.id);
  res.json({ message: 'Password updated successfully' });
});

router.post('/verify-email', (req, res) => {
  const { token } = req.body || {};
  if (!token) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Token required' } });
  const db = getDb();
  const row = db.prepare(`
    SELECT * FROM email_verification_tokens
    WHERE token = ? AND used_at IS NULL AND datetime(expires_at) > datetime('now')
  `).get(token);
  if (!row) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid or expired token' } });
  }
  db.prepare('UPDATE users SET email_verified = 1, updated_at = datetime(\'now\') WHERE id = ?').run(row.user_id);
  db.prepare('UPDATE email_verification_tokens SET used_at = datetime(\'now\') WHERE id = ?').run(row.id);
  res.json({ message: 'Email verified' });
});

module.exports = router;