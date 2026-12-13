const express = require('express');
const { getDb } = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

function mapNotification(row) {
  let data = null;
  try { data = row.data ? JSON.parse(row.data) : null; } catch { data = null; }
  return {
    id: row.id,
    type: row.type,
    title: row.title,
    body: row.body,
    data,
    read: !!row.read_at,
    readAt: row.read_at,
    createdAt: row.created_at
  };
}

router.get('/', authRequired, (req, res) => {
  const db = getDb();
  const limit = Math.min(100, Number(req.query.limit) || 50);
  const rows = db.prepare(`
    SELECT * FROM notifications WHERE user_id = ? ORDER BY created_at DESC LIMIT ?
  `).all(req.user.id, limit);
  res.json({ data: rows.map(mapNotification) });
});

router.get('/unread-count', authRequired, (req, res) => {
  const db = getDb();
  const count = db.prepare(
    'SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read_at IS NULL'
  ).get(req.user.id).c;
  res.json({ count });
});

router.patch('/:id/read', authRequired, (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM notifications WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Notification not found' } });
  db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE id = ?`).run(req.params.id);
  res.json({ data: mapNotification(db.prepare('SELECT * FROM notifications WHERE id = ?').get(req.params.id)) });
});

router.patch('/read-all', authRequired, (req, res) => {
  const db = getDb();
  db.prepare(`UPDATE notifications SET read_at = datetime('now') WHERE user_id = ? AND read_at IS NULL`).run(req.user.id);
  res.json({ ok: true });
});

module.exports = router;