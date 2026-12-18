const express = require('express');
const { v4: uuid } = require('uuid');
const { query, withTransaction } = require('../db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();

router.post('/advertiser', authRequired, async (req, res, next) => {
  try {
    if (req.user.role !== 'landlord') return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Only landlords can request advertiser verification' } });
    await query(`INSERT INTO advertiser_verifications(id,user_id,status,note) VALUES($1,$2,'pending',$3)
      ON CONFLICT DO NOTHING`, [uuid(), req.user.id, String(req.body?.note || '').slice(0, 1000) || null]);
    await query("UPDATE users SET landlord_verification_status='pending',updated_at=NOW() WHERE id=$1", [req.user.id]);
    res.status(201).json({ ok: true, status: 'pending' });
  } catch (error) { next(error); }
});

router.post('/property/:id', authRequired, async (req, res, next) => {
  try {
    const property = (await query('SELECT * FROM properties WHERE id=$1', [req.params.id])).rows[0];
    if (!property) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    if (req.user.role !== 'admin' && property.landlord_id !== req.user.id) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot verify another landlord property' } });
    await query('INSERT INTO property_verifications(id,property_id,status,note) VALUES($1,$2,$3,$4)', [uuid(), property.id, 'pending', String(req.body?.note || '').slice(0, 1000) || null]);
    res.status(201).json({ ok: true, status: 'pending' });
  } catch (error) { next(error); }
});

router.get('/queue', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const advertiser = await query("SELECT * FROM advertiser_verifications WHERE status='pending' ORDER BY created_at DESC");
    const property = await query("SELECT * FROM property_verifications WHERE status='pending' ORDER BY created_at DESC");
    res.json({ data: { advertisers: advertiser.rows, properties: property.rows } });
  } catch (error) { next(error); }
});

router.patch('/:id', authRequired, requireRole('admin'), async (req, res, next) => {
  try {
    const status = req.body?.status;
    if (!['approved', 'rejected'].includes(status)) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Status must be approved or rejected' } });
    const note = String(req.body?.note || '').trim();
    if (!note) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Review note is required' } });
    await withTransaction(async client => {
      const advertiser = (await client.query('SELECT * FROM advertiser_verifications WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
      if (advertiser) {
        await client.query('UPDATE advertiser_verifications SET status=$1,note=$2,reviewer_id=$3,reviewed_at=NOW(),updated_at=NOW() WHERE id=$4', [status, note, req.user.id, advertiser.id]);
        await client.query("UPDATE users SET landlord_verification_status=$1,verified=$2,updated_at=NOW() WHERE id=$3", [status === 'approved' ? 'verified' : 'rejected', status === 'approved', advertiser.user_id]);
        await client.query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)', [uuid(), req.user.id, 'advertiser.verification', 'user', advertiser.user_id, JSON.stringify({ status, note })]);
        return;
      }
      const property = (await client.query('SELECT * FROM property_verifications WHERE id=$1 FOR UPDATE', [req.params.id])).rows[0];
      if (!property) {
        const error = new Error('Verification request not found');
        error.status = 404;
        error.code = 'NOT_FOUND';
        throw error;
      }
      await client.query('UPDATE property_verifications SET status=$1,note=$2,reviewer_id=$3,reviewed_at=NOW(),updated_at=NOW() WHERE id=$4', [status, note, req.user.id, property.id]);
      await client.query('UPDATE properties SET verified=$1,updated_at=NOW() WHERE id=$2', [status === 'approved', property.property_id]);
      await client.query('INSERT INTO admin_audit_log(id,actor_id,action,target_type,target_id,details) VALUES($1,$2,$3,$4,$5,$6)', [uuid(), req.user.id, 'property.verification', 'property', property.property_id, JSON.stringify({ status, note })]);
    });
    res.json({ ok: true, status });
  } catch (error) {
    if (error.status) return res.status(error.status).json({ error: { code: error.code, message: error.message } });
    next(error);
  }
});

module.exports = router;
