const jwt = require('jsonwebtoken');
const crypto = require('crypto');
const { query } = require('../db');

const EMAIL_VERIFICATION_REQUIRED = process.env.EMAIL_VERIFICATION_REQUIRED !== 'false';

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

function signRefreshToken(user) {
  return jwt.sign(
    { sub: user.id, role: user.role, ver: user.token_version || 0, type: 'refresh' },
    JWT_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || '30d' }
  );
}

async function authRequired(req, res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const result = await query('SELECT * FROM users WHERE id=$1', [payload.sub]);
    const user = result.rows[0];
    if (!user || user.suspended || payload.ver !== (user.token_version || 0)) {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid session' } });
    }
    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'JsonWebTokenError' || error.name === 'TokenExpiredError') {
      return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Invalid or expired token' } });
    }
    next(error);
  }
}

async function optionalAuth(req, _res, next) {
  const header = req.headers.authorization || '';
  const token = header.startsWith('Bearer ') ? header.slice(7) : null;
  if (!token) return next();
  try {
    const payload = jwt.verify(token, JWT_SECRET);
    const result = await query('SELECT * FROM users WHERE id=$1', [payload.sub]);
    const user = result.rows[0];
    if (user && !user.suspended && payload.ver === (user.token_version || 0)) req.user = user;
  } catch {}
  next();
}

function requireRole(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: { code: 'UNAUTHORIZED', message: 'Authentication required' } });
    if (!roles.includes(req.user.role)) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Insufficient permissions' } });
    next();
  };
}

function requireVerifiedEmail(req, res, next) {
  if (EMAIL_VERIFICATION_REQUIRED && req.user?.role !== 'admin' && !req.user?.email_verified) {
    return res.status(403).json({ error: { code: 'EMAIL_VERIFICATION_REQUIRED', message: 'Verify your email address to use this feature' } });
  }
  next();
}

async function hasPropertyEntitlement(userId, purpose) {
  const category = purpose === 'sale' ? 'sale' : 'rental';
  const result = await query(`
    SELECT id,status,trial_expires_at,expires_at
    FROM landlord_entitlements
    WHERE user_id=$1 AND category=$2
      AND ((status='trial_active' AND trial_expires_at > NOW())
           OR (status='active' AND expires_at > NOW())
           OR (status='overdue' AND expires_at > NOW()))
    LIMIT 1`, [userId, category]);
  return result.rows[0] || null;
}

async function hasActiveSubscription(userId) {
  const result = await query(`
    SELECT e.*, p.plan_id, p.amount_kes
    FROM landlord_entitlements e
    LEFT JOIN subscription_plans p ON p.category=e.category
    WHERE e.user_id=$1
      AND ((e.status='trial_active' AND e.trial_expires_at > NOW())
           OR (e.status='active' AND e.expires_at > NOW())
           OR (e.status='overdue' AND e.expires_at > NOW()))
    ORDER BY COALESCE(e.expires_at,e.trial_expires_at) DESC LIMIT 1`, [userId]);
  return result.rows[0] || null;
}

function requireActiveSubscription(req, res, next) {
  return hasPropertyEntitlement(req.user.id, req.subscriptionPurpose || 'rent')
    .then(entitlement => {
      if (req.user.role !== 'admin' && !entitlement) {
        return res.status(402).json({ error: { code: 'SUBSCRIPTION_REQUIRED', message: 'An active subscription is required for this action' } });
      }
      req.subscription = entitlement;
      next();
    })
    .catch(next);
}

function publicUser(user) {
  if (!user) return null;
  return {
    id: user.id, fullName: user.full_name, email: user.email, phone: user.phone,
    role: user.role, accountType: user.account_type, businessName: user.business_name,
    location: user.location, countyCode: user.county_code || null,
    subCountyId: user.subcounty_id || null, preferredLocation: user.preferred_location || null,
    propertyInterest: user.property_interest || null,
    landlordVerificationStatus: user.landlord_verification_status || 'not_started',
    verified: !!user.verified, photoUrl: user.photo_url,
    emailVerified: !!user.email_verified, showPhone: !!user.show_phone,
    createdAt: user.created_at
  };
}

module.exports = {
  JWT_SECRET, signToken, signRefreshToken, authRequired, optionalAuth, requireRole,
  requireVerifiedEmail, hasActiveSubscription, hasPropertyEntitlement,
  requireActiveSubscription, publicUser
};
