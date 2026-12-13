const express = require('express');
const { getDb } = require('../db');
const { authRequired, requireRole, publicUser } = require('../middleware/auth');
const { resolveLocation } = require('../services/locations');
const { v4: uuid } = require('uuid');

const router = express.Router();

router.get('/me', authRequired, (req, res) => {
  res.json({ user: publicUser(req.user) });
});

router.patch('/me', authRequired, (req, res) => {
  const { fullName, phone, businessName, location, showPhone, countyCode, subCountyId, preferredLocation, propertyInterest } = req.body || {};
  const db = getDb();
  const updatesLocation = countyCode !== undefined || subCountyId !== undefined;
  const locationResult = updatesLocation
    ? resolveLocation(countyCode || req.user.county_code, subCountyId || '')
    : null;
  if (locationResult?.error) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: locationResult.error } });
  }
  if (propertyInterest !== undefined && !['rent', 'buy', 'both'].includes(propertyInterest)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid property interest' } });
  }
  db.prepare(`
    UPDATE users SET
      full_name = COALESCE(?, full_name),
      phone = COALESCE(?, phone),
      business_name = COALESCE(?, business_name),
      location = COALESCE(?, location),
      county_code = ?,
      subcounty_id = ?,
      preferred_location = COALESCE(?, preferred_location),
      property_interest = COALESCE(?, property_interest),
      show_phone = COALESCE(?, show_phone),
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    fullName || null,
    phone || null,
    businessName !== undefined ? businessName : null,
    location || null,
    locationResult?.county.code || req.user.county_code || null,
    updatesLocation ? locationResult?.subCounty?.id || null : req.user.subcounty_id || null,
    preferredLocation || null,
    propertyInterest || null,
    showPhone !== undefined ? (showPhone ? 1 : 0) : null,
    req.user.id
  );
  const user = db.prepare('SELECT * FROM users WHERE id = ?').get(req.user.id);
  res.json({ user: publicUser(user) });
});

// Admin user list
router.get('/', authRequired, requireRole('admin'), (req, res) => {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC LIMIT 200').all();
  res.json({ data: rows.map(publicUser) });
});

router.patch('/:id/suspend', authRequired, requireRole('admin'), (req, res) => {
  const db = getDb();
  const suspended = req.body?.suspended ? 1 : 0;
  const transaction = db.transaction(() => {
    db.prepare('UPDATE users SET suspended = ?, updated_at = datetime(\'now\') WHERE id = ?')
      .run(suspended, req.params.id);
    db.prepare(`
      INSERT INTO admin_audit_log (id, actor_id, action, target_type, target_id, details)
      VALUES (?, ?, ?, 'user', ?, ?)
    `).run(uuid(), req.user.id, suspended ? 'user.suspend' : 'user.unsuspend', req.params.id, JSON.stringify({ suspended: !!suspended }));
  });
  transaction();
  res.json({ ok: true, suspended: !!suspended });
});

router.patch('/:id/verification', authRequired, requireRole('admin'), (req, res) => {
  const { status, note, propertyAuthorityStatus, phoneVerified } = req.body || {};
  const allowedStatuses = ['pending', 'under_review', 'verified', 'rejected', 'additional_information_required', 'suspended'];
  const allowedAuthority = ['not_provided', 'pending', 'approved', 'rejected'];
  if (!allowedStatuses.includes(status) || !note || String(note).trim().length > 500) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'A valid verification status and review note are required' } });
  }
  if (propertyAuthorityStatus !== undefined && !allowedAuthority.includes(propertyAuthorityStatus)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid property authority status' } });
  }

  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE id = ? AND role = ?').get(req.params.id, 'landlord');
  if (!user) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Landlord not found' } });
  const authority = propertyAuthorityStatus || user.property_authority_status;
  if (status === 'verified' && (!user.identity_hash || !user.email_verified || !phoneVerified || authority !== 'approved')) {
    return res.status(409).json({
      error: {
        code: 'VERIFICATION_REQUIREMENTS_NOT_MET',
        message: 'Verified email, admin-confirmed phone, identity deduplication and approved property authority are required'
      }
    });
  }

  const transaction = db.transaction(() => {
    db.prepare(`
      UPDATE users SET
        landlord_verification_status = ?,
        property_authority_status = ?,
        phone_verified = CASE WHEN ? THEN 1 ELSE phone_verified END,
        verified = ?,
        updated_at = datetime('now')
      WHERE id = ?
    `).run(status, authority, phoneVerified ? 1 : 0, status === 'verified' ? 1 : 0, user.id);
    db.prepare(`
      INSERT INTO landlord_verification_history (id, user_id, actor_id, status, note)
      VALUES (?, ?, ?, ?, ?)
    `).run(uuid(), user.id, req.user.id, status, String(note).trim());
    db.prepare(`
      INSERT INTO admin_audit_log (id, actor_id, action, target_type, target_id, details)
      VALUES (?, ?, 'landlord.verification', 'user', ?, ?)
    `).run(uuid(), req.user.id, user.id, JSON.stringify({ status, authority, phoneVerified: !!phoneVerified, note: String(note).trim() }));

    if (status === 'verified') {
      const claim = db.prepare(`
        INSERT OR IGNORE INTO landlord_trial_claims (identity_hash, user_id)
        VALUES (?, ?)
      `).run(user.identity_hash, user.id);
      if (claim.changes) {
        const now = new Date();
        const start = now.toISOString();
        const end = new Date(now.getTime() + 48 * 60 * 60 * 1000).toISOString();
        const insertEntitlement = db.prepare(`
          INSERT OR IGNORE INTO landlord_entitlements
            (id, user_id, category, status, trial_started_at, trial_expires_at, created_at, updated_at)
          VALUES (?, ?, ?, 'trial_active', ?, ?, datetime('now'), datetime('now'))
        `);
        insertEntitlement.run(uuid(), user.id, 'rental', start, end);
        insertEntitlement.run(uuid(), user.id, 'sale', start, end);
      }
    }
  });
  transaction();
  res.json({ user: publicUser(db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)) });
});

module.exports = router;