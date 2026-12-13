const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { getDb } = require('../db');

const JWT_SECRET = process.env.JWT_SECRET || (
  process.env.NODE_ENV === 'production' ? '' : crypto.randomBytes(32).toString('hex')
);
if (process.env.NODE_ENV === 'production' &&
    (!JWT_SECRET || JWT_SECRET.length < 32 || JWT_SECRET.startsWith('replace-with-'))) {
  throw new Error('A strong JWT_SECRET (at least 32 characters) must be configured in production');
}

function signToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, email: user.email, ver: user.token_version || 0 },
    JWT_SECRET,
    { expiresIn: process.env.JWT_EXPIRES_IN || '7d' }
  );
}

function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  }
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (!user || user.suspended || payload.ver !== (user.token_version || 0)) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid session' } });
    }
    req.user = user;
    next();
  } catch {
    return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
  }
}

function optionalAuth(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const db = getDb();
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(payload.sub);
    if (user && !user.suspended && payload.ver === (user.token_version || 0)) req.user = user;
  } catch { /* ignore */ }
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
    }
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
    }
    next();
  };
}

function requireVerifiedEmail(req, res, next) {
  if (req.user?.role !== 'admin' && !req.user?.email_verified) {
    return res.status(403).json({
      error: { code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address to use this feature' }
    });
  }
  next();
}

function hasActiveSubscription(userId) {
  const db = getDb();
  const graceDays = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'grace_period_days'"
  ).get()?.value || 0);
  return db.prepare(`
    SELECT e.id, COALESCE(p.plan_id, e.category) AS plan_id, e.status, p.amount_kes,
      e.trial_started_at, e.trial_expires_at,
      COALESCE(e.started_at, e.trial_started_at) AS started_at,
      COALESCE(e.expires_at, e.trial_expires_at) AS expires_at
    FROM landlord_entitlements e
    LEFT JOIN subscription_plans p
      ON p.category = e.category AND p.active = 1
    WHERE e.user_id = ? AND (
      (e.status = 'active' AND datetime(e.expires_at) > datetime('now')) OR
      (e.status = 'trial_active' AND datetime(e.trial_expires_at) > datetime('now')) OR
      (e.status = 'overdue' AND datetime(e.expires_at, '+' || ? || ' days') > datetime('now'))
    )
    ORDER BY COALESCE(e.expires_at, e.trial_expires_at) DESC
    LIMIT 1
  `).get(userId, graceDays) || null;
}

function hasPropertyEntitlement(userId, purpose) {
  const category = purpose === 'sale' ? 'sale' : 'rental';
  const db = getDb();
  const graceDays = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'grace_period_days'"
  ).get()?.value || 0);
  return db.prepare(`
    SELECT id, status, trial_expires_at, expires_at
    FROM landlord_entitlements
    WHERE user_id = ? AND category = ? AND (
      (status = 'trial_active' AND datetime(trial_expires_at) > datetime('now')) OR
      (status = 'active' AND datetime(expires_at) > datetime('now')) OR
      (status = 'overdue' AND datetime(expires_at, '+' || ? || ' days') > datetime('now'))
    )
    LIMIT 1
  `).get(userId, category, graceDays) || null;
}

function requireActiveSubscription(req, res, next) {
  if (req.user.role === 'admin') return next();
  const sub = hasActiveSubscription(req.user.id);
  if (!sub) {
    return res.status(402).json({
      error: { code: 'SUBSCRIPTION_REQUIRED', message: 'An active subscription is required for this action' }
    });
  }
  req.subscription = sub;
  next();
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id,
    fullName: user.full_name,
    email: user.email,
    phone: user.phone,
    role: user.role,
    accountType: user.account_type,
    businessName: user.business_name,
    location: user.location,
    countyCode: user.county_code || null,
    subCountyId: user.subcounty_id || null,
    preferredLocation: user.preferred_location || null,
    propertyInterest: user.property_interest || null,
    landlordVerificationStatus: user.landlord_verification_status || 'not_started',
    verified: !!user.verified,
    photoUrl: user.photo_url,
    emailVerified: !!user.email_verified,
    showPhone: !!user.show_phone,
    createdAt: user.created_at
  };
}

module.exports = {
  JWT_SECRET,
  signToken,
  authRequired,
  optionalAuth,
  requireRole,
  requireVerifiedEmail,
  hasActiveSubscription,
  hasPropertyEntitlement,
  requireActiveSubscription,
  publicUser
};