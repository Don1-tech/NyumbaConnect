const express = require('express');
const { v4: uuid } = require('uuid');
const { query, withTransaction } = require('../db');
const { authRequired } = require('../middleware/auth');

const router = express.Router();

router.get('/conversations', authRequired, async (req, res, next) => {
  try {
    const result = await query(`
      SELECT c.*,
        (SELECT COUNT(*)::int FROM messages m
         WHERE m.conversation_id=c.id AND m.sender_id<>$1 AND m.read_at IS NULL) unread_count
      FROM conversations c
      JOIN conversation_participants cp ON cp.conversation_id=c.id
      WHERE cp.user_id=$1
      ORDER BY c.updated_at DESC`, [req.user.id]);
    res.json({ data: result.rows });
  } catch (error) { next(error); }
});

router.post('/conversations', authRequired, async (req, res, next) => {
  try {
    const participantIds = Array.isArray(req.body?.participantIds) ? [...new Set(req.body.participantIds)].filter(Boolean) : [];
    if (!participantIds.length) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'At least one participant is required' } });
    const id = uuid();
    await withTransaction(async client => {
      await client.query('INSERT INTO conversations(id,property_id) VALUES($1,$2)', [id, req.body?.propertyId || null]);
      await client.query('INSERT INTO conversation_participants(conversation_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [id, req.user.id]);
      for (const participantId of participantIds) {
        if (participantId === req.user.id) continue;
        const exists = await client.query('SELECT id FROM users WHERE id=$1', [participantId]);
        if (exists.rows[0]) await client.query('INSERT INTO conversation_participants(conversation_id,user_id) VALUES($1,$2) ON CONFLICT DO NOTHING', [id, participantId]);
      }
    });
    res.status(201).json({ data: { id } });
  } catch (error) { next(error); }
});

router.get('/conversations/:id/messages', authRequired, async (req, res, next) => {
  try {
    const participant = (await query('SELECT 1 FROM conversation_participants WHERE conversation_id=$1 AND user_id=$2', [req.params.id, req.user.id])).rows[0];
    if (!participant) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot access this conversation' } });
    const result = await query('SELECT * FROM messages WHERE conversation_id=$1 ORDER BY created_at ASC', [req.params.id]);
    await query('UPDATE messages SET read_at=NOW() WHERE conversation_id=$1 AND sender_id<>$2 AND read_at IS NULL', [req.params.id, req.user.id]);
    res.json({ data: result.rows });
  } catch (error) { next(error); }
});

router.post('/conversations/:id/messages', authRequired, async (req, res, next) => {
  try {
    const body = String(req.body?.body || '').trim();
    if (!body) return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Message body is required' } });
    const participant = (await query('SELECT 1 FROM conversation_participants WHERE conversation_id=$1 AND user_id=$2', [req.params.id, req.user.id])).rows[0];
    if (!participant) return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Cannot access this conversation' } });
    const id = uuid();
    await withTransaction(async client => {
      await client.query('INSERT INTO messages(id,conversation_id,sender_id,body) VALUES($1,$2,$3,$4)', [id, req.params.id, req.user.id, body]);
      await client.query('UPDATE conversations SET updated_at=NOW() WHERE id=$1', [req.params.id]);
    });
    res.status(201).json({ data: { id, conversationId: req.params.id, body } });
  } catch (error) { next(error); }
});

module.exports = router;
