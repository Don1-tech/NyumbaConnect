const express = require('express');
const { v4: uuid } = require('uuid');
const { getDb } = require('../db');
const { authRequired, requireRole, requireVerifiedEmail } = require('../middleware/auth');
const { notifyEnquiry } = require('../services/notifications');
const { hasPublicEntitlement } = require('../services/properties');

const router = express.Router();

function mapEnquiry(row) {
  return {
    id: row.id,
    propertyId: row.property_id,
    landlordId: row.landlord_id,
    seekerId: row.seeker_id,
    name: row.name,
    phone: row.phone,
    email: row.email,
    message: row.message,
    status: row.status,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    propertyTitle: row.property_title || null
  };
}

router.post('/', authRequired, requireRole('seeker'), requireVerifiedEmail, (req, res) => {
  try {
    const { propertyId, name, phone, email, message } = req.body || {};
    if (!propertyId || !message) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'propertyId and message are required' } });
    }
    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ? AND status = ?').get(propertyId, 'published');
    if (!property || !hasPublicEntitlement(property.landlord_id, property.purpose)) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    }
    const id = uuid();
    db.prepare(`
      INSERT INTO enquiries (id, property_id, landlord_id, seeker_id, name, phone, email, message, status, created_at, updated_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'new', datetime('now'), datetime('now'))
    `).run(
      id, propertyId, property.landlord_id, req.user.id,
      name || req.user.full_name,
      phone || req.user.phone || '',
      email || req.user.email,
      message
    );
    const enquiry = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(id);
    notifyEnquiry(enquiry, property);
    res.status(201).json({ data: mapEnquiry(enquiry) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to send enquiry' } });
  }
});

router.get('/mine', authRequired, (req, res) => {
  const db = getDb();
  let rows;
  if (req.user.role === 'landlord') {
    rows = db.prepare(`
      SELECT e.*, p.title as property_title FROM enquiries e
      LEFT JOIN properties p ON p.id = e.property_id
      WHERE e.landlord_id = ? ORDER BY e.created_at DESC
    `).all(req.user.id);
  } else {
    rows = db.prepare(`
      SELECT e.*, p.title as property_title FROM enquiries e
      LEFT JOIN properties p ON p.id = e.property_id
      WHERE e.seeker_id = ? ORDER BY e.created_at DESC
    `).all(req.user.id);
  }
  res.json({ data: rows.map(mapEnquiry) });
});

router.get('/:id', authRequired, (req, res) => {
  const db = getDb();
  const row = db.prepare(`
    SELECT e.*, p.title as property_title FROM enquiries e
    LEFT JOIN properties p ON p.id = e.property_id WHERE e.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Enquiry not found' } });
  if (req.user.role !== 'admin' && req.user.id !== row.landlord_id && req.user.id !== row.seeker_id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
  }
  res.json({ data: mapEnquiry(row) });
});

router.patch('/:id/status', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const { status } = req.body || {};
  if (!['new', 'read', 'replied', 'closed'].includes(status)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid status' } });
  }
  const db = getDb();
  const row = db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Enquiry not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your enquiry' } });
  }
  db.prepare(`UPDATE enquiries SET status=?, updated_at=datetime('now') WHERE id=?`).run(status, req.params.id);
  res.json({ data: mapEnquiry(db.prepare('SELECT * FROM enquiries WHERE id = ?').get(req.params.id)) });
});

module.exports = router;