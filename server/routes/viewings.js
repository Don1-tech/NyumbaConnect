const express = require('express');
const { v4: uuid } = require('uuid');
const { getDb } = require('../db');
const { authRequired, requireRole, requireVerifiedEmail } = require('../middleware/auth');
const { notifyViewingRequest, notifyViewingStatus } = require('../services/notifications');
const { hasPublicEntitlement } = require('../services/properties');

const router = express.Router();

function mapViewing(row) {
  if (!row) return null;
  return {
    id: row.id,
    reference: row.reference,
    propertyId: row.property_id,
    landlordId: row.landlord_id,
    seekerId: row.seeker_id,
    seekerName: row.seeker_name,
    seekerPhone: row.seeker_phone,
    seekerEmail: row.seeker_email,
    preferredDate: row.preferred_date,
    preferredTime: row.preferred_time,
    message: row.message,
    status: row.status,
    landlordMessage: row.landlord_message,
    proposedDate: row.proposed_date,
    proposedTime: row.proposed_time,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    propertyTitle: row.property_title || null
  };
}

router.post('/', authRequired, requireRole('seeker'), requireVerifiedEmail, (req, res) => {
  try {
    const { propertyId, preferredDate, preferredTime, message, name, phone, email } = req.body || {};
    if (!propertyId || !preferredDate) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'propertyId and preferredDate are required' } });
    }
    const dateObj = new Date(preferredDate);
    if (isNaN(dateObj.getTime()) || dateObj < new Date(new Date().toDateString())) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'preferredDate must be today or a future date' } });
    }

    const db = getDb();
    const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(propertyId);
    if (!property || property.status !== 'published' || !hasPublicEntitlement(property.landlord_id, property.purpose)) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not available for viewing' } });
    }

    // Prevent duplicate pending requests
    const dup = db.prepare(`
      SELECT id FROM viewings
      WHERE property_id = ? AND seeker_id = ? AND status = 'pending'
    `).get(propertyId, req.user.id);
    if (dup) {
      return res.status(409).json({
        error: { code: 'DUPLICATE', message: 'You already have a pending viewing request for this property' }
      });
    }

    const id = uuid();
    const reference = 'VR-' + Date.now().toString(36).toUpperCase() + '-' + id.slice(0, 4).toUpperCase();
    const seekerName = name || req.user.full_name;
    const seekerPhone = phone || req.user.phone;
    if (!seekerPhone) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Phone number is required' } });
    }

    db.prepare(`
      INSERT INTO viewings (
        id, reference, property_id, landlord_id, seeker_id, seeker_name, seeker_phone, seeker_email,
        preferred_date, preferred_time, message, status, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', datetime('now'), datetime('now'))
    `).run(
      id, reference, propertyId, property.landlord_id, req.user.id,
      seekerName, seekerPhone, email || req.user.email,
      preferredDate, preferredTime || null, message || null
    );

    const viewing = db.prepare('SELECT * FROM viewings WHERE id = ?').get(id);
    notifyViewingRequest(viewing, property);

    res.status(201).json({ data: mapViewing(viewing) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create viewing request' } });
  }
});

router.get('/mine', authRequired, (req, res) => {
  const db = getDb();
  let rows;
  if (req.user.role === 'landlord') {
    rows = db.prepare(`
      SELECT v.*, p.title as property_title FROM viewings v
      LEFT JOIN properties p ON p.id = v.property_id
      WHERE v.landlord_id = ? ORDER BY v.created_at DESC
    `).all(req.user.id);
  } else {
    rows = db.prepare(`
      SELECT v.*, p.title as property_title FROM viewings v
      LEFT JOIN properties p ON p.id = v.property_id
      WHERE v.seeker_id = ? ORDER BY v.created_at DESC
    `).all(req.user.id);
  }
  res.json({ data: rows.map(mapViewing) });
});

router.get('/:id', authRequired, (req, res) => {
  const db = getDb();
  const row = db.prepare(`
    SELECT v.*, p.title as property_title FROM viewings v
    LEFT JOIN properties p ON p.id = v.property_id
    WHERE v.id = ?
  `).get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Viewing not found' } });
  if (req.user.role !== 'admin' && req.user.id !== row.landlord_id && req.user.id !== row.seeker_id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
  }
  res.json({ data: mapViewing(row) });
});

router.patch('/:id/status', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const { status, landlordMessage, proposedDate, proposedTime } = req.body || {};
  const allowed = ['accepted', 'declined', 'reschedule_proposed', 'completed', 'cancelled'];
  if (!allowed.includes(status)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid status' } });
  }
  if (status === 'reschedule_proposed' && !proposedDate) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'proposedDate required for reschedule' } });
  }

  const db = getDb();
  const row = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Viewing not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your viewing request' } });
  }

  db.prepare(`
    UPDATE viewings SET
      status = ?,
      landlord_message = ?,
      proposed_date = ?,
      proposed_time = ?,
      updated_at = datetime('now')
    WHERE id = ?
  `).run(
    status,
    landlordMessage || null,
    proposedDate || null,
    proposedTime || null,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(updated.property_id);
  notifyViewingStatus(updated, property || { title: 'Property' }, updated.seeker_id);

  res.json({ data: mapViewing(updated) });
});

router.post('/:id/reschedule', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  req.body = { ...req.body, status: 'reschedule_proposed' };
  // Reuse status handler logic by calling next-like flow
  const { proposedDate, proposedTime, landlordMessage } = req.body || {};
  if (!proposedDate) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'proposedDate required' } });
  }
  const db = getDb();
  const row = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Viewing not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your viewing request' } });
  }
  db.prepare(`
    UPDATE viewings SET status='reschedule_proposed', proposed_date=?, proposed_time=?, landlord_message=?, updated_at=datetime('now')
    WHERE id=?
  `).run(proposedDate, proposedTime || null, landlordMessage || null, req.params.id);
  const updated = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(updated.property_id);
  notifyViewingStatus(updated, property || { title: 'Property' }, updated.seeker_id);
  res.json({ data: mapViewing(updated) });
});

router.post('/:id/cancel', authRequired, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Viewing not found' } });
  if (req.user.role !== 'admin' && req.user.id !== row.landlord_id && req.user.id !== row.seeker_id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Access denied' } });
  }
  db.prepare(`UPDATE viewings SET status='cancelled', updated_at=datetime('now') WHERE id=?`).run(req.params.id);
  const updated = db.prepare('SELECT * FROM viewings WHERE id = ?').get(req.params.id);
  const property = db.prepare('SELECT * FROM properties WHERE id = ?').get(updated.property_id);
  const notifyUser = req.user.id === row.seeker_id ? row.landlord_id : row.seeker_id;
  notifyViewingStatus(updated, property || { title: 'Property' }, notifyUser);
  res.json({ data: mapViewing(updated) });
});

module.exports = router;