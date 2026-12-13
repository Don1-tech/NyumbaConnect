const express = require('express');
const { v4: uuid } = require('uuid');
const { getDb } = require('../db');
const { authRequired, requireRole } = require('../middleware/auth');

const router = express.Router();
const settingKeys = {
  rentPriceLimitKes: { key: 'rent_price_limit_kes', minimum: 1 },
  salePriceLimitKes: { key: 'sale_price_limit_kes', minimum: 1 },
  gracePeriodDays: { key: 'grace_period_days', minimum: 0 }
};

function readSetting(db, key, fallback) {
  const row = db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key);
  return Number(row?.value || fallback);
}

router.get('/public', (_req, res) => {
  const db = getDb();
  res.json({
    rentPriceLimitKes: readSetting(db, 'rent_price_limit_kes', 150000),
    salePriceLimitKes: readSetting(db, 'sale_price_limit_kes', 40000000),
    landlordTrialHours: 48,
    gracePeriodDays: readSetting(db, 'grace_period_days', 3)
  });
});

router.patch('/pricing', authRequired, requireRole('admin'), (req, res) => {
  const values = req.body || {};
  const entries = [];
  for (const [field, setting] of Object.entries(settingKeys)) {
    if (values[field] === undefined) continue;
    const value = Number(values[field]);
    if (!Number.isSafeInteger(value) || value < setting.minimum) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: `${field} is invalid` } });
    }
    entries.push([setting.key, String(value)]);
  }
  if (!entries.length) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'No pricing settings were provided' } });
  }
  const db = getDb();
  const transaction = db.transaction(() => {
    const save = db.prepare(`
      INSERT INTO platform_settings (key, value, updated_at)
      VALUES (?, ?, datetime('now'))
      ON CONFLICT(key) DO UPDATE SET value = excluded.value, updated_at = datetime('now')
    `);
    for (const entry of entries) save.run(...entry);
    db.prepare(`
      INSERT INTO admin_audit_log (id, actor_id, action, target_type, details)
      VALUES (?, ?, 'platform.pricing.update', 'platform_settings', ?)
    `).run(uuid(), req.user.id, JSON.stringify(Object.fromEntries(entries)));
  });
  transaction();
  res.json({
    rentPriceLimitKes: readSetting(db, 'rent_price_limit_kes', 150000),
    salePriceLimitKes: readSetting(db, 'sale_price_limit_kes', 40000000),
    landlordTrialHours: 48,
    gracePeriodDays: readSetting(db, 'grace_period_days', 3)
  });
});

module.exports = router;
