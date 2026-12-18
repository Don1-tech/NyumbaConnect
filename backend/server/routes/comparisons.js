const express = require('express');
const { query } = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/', authRequired, async (req, res, next) => {
  try {
    const result = await query(`
      SELECT p.* FROM comparisons c
      JOIN properties p ON p.id=c.property_id
      WHERE c.user_id=$1 ORDER BY c.created_at DESC`, [req.user.id]);
    res.json({ data: result.rows });
  } catch (error) { next(error); }
});

router.post('/:propertyId', authRequired, async (req, res, next) => {
  try {
    const property = (await query("SELECT id FROM properties WHERE id=$1 AND status='published'", [req.params.propertyId])).rows[0];
    if (!property) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    await query('INSERT INTO comparisons(user_id,property_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.propertyId]);
    res.status(201).json({ ok: true, propertyId: req.params.propertyId });
  } catch (error) { next(error); }
});

router.delete('/:propertyId', authRequired, async (req, res, next) => {
  try {
    await query('DELETE FROM comparisons WHERE user_id=$1 AND property_id=$2', [req.user.id, req.params.propertyId]);
    res.json({ ok: true });
  } catch (error) { next(error); }
});

module.exports = router;
