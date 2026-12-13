const express = require('express');
const { getDb } = require('../db');
const { authRequired, requireRole, requireVerifiedEmail } = require('../middleware/auth');
const { mapProperty, hasPublicEntitlement } = require('../services/properties');

const router = express.Router();

router.get('/', authRequired, (req, res) => {
  const db = getDb();
  const rows = db.prepare(`
    SELECT p.* FROM favourites f
    JOIN properties p ON p.id = f.property_id
    WHERE f.user_id = ? AND p.status = 'published'
      AND EXISTS (
        SELECT 1 FROM users owner
        JOIN landlord_entitlements e ON e.user_id = owner.id
        WHERE owner.id = p.landlord_id AND owner.verified = 1
          AND e.category = CASE WHEN p.purpose = 'sale' THEN 'sale' ELSE 'rental' END
          AND (
            (e.status = 'trial_active' AND datetime(e.trial_expires_at) > datetime('now')) OR
            (e.status = 'active' AND datetime(e.expires_at) > datetime('now'))
          )
      )
    ORDER BY f.created_at DESC
  `).all(req.user.id);
  res.json({ data: rows.map(r => mapProperty(r)) });
});

router.post('/:propertyId', authRequired, requireRole('seeker'), requireVerifiedEmail, (req, res) => {
  const db = getDb();
  const prop = db.prepare('SELECT * FROM properties WHERE id = ? AND status = ?').get(req.params.propertyId, 'published');
  if (!prop) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (!hasPublicEntitlement(prop.landlord_id, prop.purpose)) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  db.prepare(`
    INSERT OR IGNORE INTO favourites (user_id, property_id, created_at) VALUES (?, ?, datetime('now'))
  `).run(req.user.id, req.params.propertyId);
  res.status(201).json({ ok: true, favourited: true });
});

router.delete('/:propertyId', authRequired, (req, res) => {
  const db = getDb();
  db.prepare('DELETE FROM favourites WHERE user_id = ? AND property_id = ?').run(req.user.id, req.params.propertyId);
  res.json({ ok: true, favourited: false });
});

module.exports = router;