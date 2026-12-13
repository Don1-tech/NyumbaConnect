const express = require('express');
const { v4: uuid } = require('uuid');
const { getDb } = require('../db');
const { authRequired, requireRole } = require('../middleware/auth');
const { normalizePhone, stkPush } = require('../services/mpesa');

const router = express.Router();

function getPlan(category) {
  return getDb().prepare(`
    SELECT plan_id, category, name, amount_kes, billing_period_days, active, listing_limit
    FROM subscription_plans WHERE category = ?
  `).get(category);
}

function mapPlan(plan) {
  return {
    id: plan.plan_id,
    category: plan.category,
    name: plan.name,
    priceKes: plan.amount_kes,
    currency: 'KES',
    durationDays: plan.billing_period_days,
    active: !!plan.active,
    listingLimit: plan.listing_limit
  };
}

router.get('/me', authRequired, (req, res) => {
  if (req.user.role !== 'landlord') {
    return res.json({ subscription: null, entitlements: [], plan: null, history: [], freeCustomerAccess: true });
  }
  const db = getDb();
  const entitlements = db.prepare(`
    SELECT e.*, p.plan_id, p.name, p.amount_kes, p.billing_period_days
    FROM landlord_entitlements e
    LEFT JOIN subscription_plans p ON p.category = e.category
    WHERE e.user_id = ? ORDER BY e.category
  `).all(req.user.id).map(item => ({
    category: item.category,
    planId: item.plan_id,
    planName: item.name,
    status: item.status,
    amountKes: item.amount_kes,
    durationDays: item.billing_period_days,
    trialStartedAt: item.trial_started_at,
    trialExpiresAt: item.trial_expires_at,
    startedAt: item.started_at,
    expiresAt: item.expires_at,
    renewalAt: item.renewal_at
  }));
  const history = db.prepare(
    'SELECT * FROM subscriptions WHERE user_id = ? ORDER BY created_at DESC LIMIT 20'
  ).all(req.user.id).map(item => ({
    id: item.id,
    planId: item.plan_id,
    status: item.status,
    amountKes: item.amount_kes,
    startedAt: item.started_at,
    expiresAt: item.expires_at,
    createdAt: item.created_at
  }));
  res.json({ subscription: entitlements.find(item => item.status === 'active' || item.status === 'trial_active') || null, entitlements, history });
});

router.get('/plans', (_req, res) => {
  const plans = getDb().prepare(`
    SELECT plan_id, category, name, amount_kes, billing_period_days, active, listing_limit
    FROM subscription_plans WHERE active = 1 ORDER BY category
  `).all();
  res.json({ data: plans.map(mapPlan) });
});

router.patch('/plans/:category', authRequired, requireRole('admin'), (req, res) => {
  const { category } = req.params;
  const { amountKes, billingPeriodDays, active, listingLimit, name } = req.body || {};
  if (!['rental', 'sale'].includes(category)) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Plan category not found' } });
  }
  const current = getPlan(category);
  const amount = amountKes === undefined ? current.amount_kes : Number(amountKes);
  const days = billingPeriodDays === undefined ? current.billing_period_days : Number(billingPeriodDays);
  const limit = listingLimit === undefined ? current.listing_limit : listingLimit;
  if (active !== undefined && typeof active !== 'boolean') {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Plan availability must be a boolean' } });
  }
  if (!Number.isSafeInteger(amount) || amount < 0 || !Number.isInteger(days) || days < 1 ||
      (limit !== null && limit !== '' && (!Number.isInteger(Number(limit)) || Number(limit) < 1))) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid price, billing period or listing limit' } });
  }
  const db = getDb();
  const plan = db.prepare(`
    UPDATE subscription_plans SET
      name = ?, amount_kes = ?, billing_period_days = ?, active = ?, listing_limit = ?,
      updated_at = datetime('now')
    WHERE category = ?
  `).run(
    name === undefined ? current.name : String(name).trim(),
    amount,
    days,
    active === undefined ? current.active : (active ? 1 : 0),
    limit === '' ? null : limit,
    category
  );
  const updated = getPlan(category);
  db.prepare(`
    INSERT INTO admin_audit_log (id, actor_id, action, target_type, target_id, details)
    VALUES (?, ?, 'subscription.plan.update', 'subscription_plan', ?, ?)
  `).run(uuid(), req.user.id, category, JSON.stringify(mapPlan(updated)));
  res.json({ data: mapPlan(updated) });
});

router.post('/checkout', authRequired, requireRole('landlord'), async (req, res) => {
  const { phone, category, method = 'mpesa' } = req.body || {};
  if (!['rental', 'sale'].includes(category)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Choose a rental or sale subscription' } });
  }
  if (method !== 'mpesa') {
    return res.status(400).json({ error: { code: 'PAYMENT_METHOD_UNAVAILABLE', message: 'M-Pesa is the only supported payment method' } });
  }
  if (!req.user.verified || !req.user.email_verified || !req.user.phone_verified) {
    return res.status(403).json({ error: { code: 'LANDLORD_VERIFICATION_REQUIRED', message: 'Verified landlord identity, email and phone are required before payment' } });
  }
  const plan = getPlan(category);
  if (!plan || !plan.active) {
    return res.status(409).json({ error: { code: 'PLAN_UNAVAILABLE', message: 'This subscription plan is not currently available' } });
  }
  let normalizedPhone;
  try {
    normalizedPhone = normalizePhone(phone || req.user.phone);
  } catch {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Enter a valid Kenyan M-Pesa phone number' } });
  }
  if (!process.env.MPESA_CONSUMER_KEY || !process.env.MPESA_CONSUMER_SECRET ||
      !process.env.MPESA_SHORTCODE || !process.env.MPESA_PASSKEY ||
      !process.env.MPESA_CALLBACK_URL) {
    return res.status(503).json({
      error: { code: 'PROVIDER_NOT_CONFIGURED', message: 'M-Pesa payment processing is not configured' }
    });
  }
  if (process.env.NODE_ENV === 'production' && !process.env.MPESA_CALLBACK_SECRET) {
    return res.status(503).json({
      error: { code: 'PROVIDER_NOT_CONFIGURED', message: 'A protected M-Pesa callback secret is required in production' }
    });
  }

  const db = getDb();
  const pending = db.prepare(`
    SELECT id FROM payments
    WHERE user_id = ? AND plan_id = ? AND method = 'mpesa' AND status = 'pending'
  `).get(req.user.id, plan.plan_id);
  if (pending) {
    return res.status(409).json({
      error: { code: 'PAYMENT_PENDING', message: 'A payment request for this plan is already awaiting confirmation' }
    });
  }
  const paymentId = uuid();
  const reference = `NC-${uuid().replace(/-/g, '').slice(0, 18).toUpperCase()}`;
  db.prepare(`
    INSERT INTO payments (id, user_id, plan_id, amount_kes, method, reference, status, created_at, updated_at)
    VALUES (?, ?, ?, ?, 'mpesa', ?, 'pending', datetime('now'), datetime('now'))
  `).run(paymentId, req.user.id, plan.plan_id, plan.amount_kes, reference);

  try {
    const result = await stkPush({
      phone: normalizedPhone,
      amount: plan.amount_kes,
      accountReference: reference,
      transactionDesc: `NyumbaConnect ${plan.name}`
    });
    const checkoutRequestId = result.CheckoutRequestID;
    if (!checkoutRequestId) throw new Error('Payment provider did not return a checkout reference');
    db.prepare(`
      UPDATE payments SET provider_ref = ?, updated_at = datetime('now') WHERE id = ?
    `).run(checkoutRequestId, paymentId);
    res.status(202).json({
      paymentId,
      reference,
      status: 'pending',
      provider: 'mpesa',
      checkoutRequestId
    });
  } catch (error) {
    db.prepare(`
      UPDATE payments SET status = 'failed', metadata = ?, updated_at = datetime('now') WHERE id = ?
    `).run(JSON.stringify({ failure: 'provider_request_failed' }), paymentId);
    console.error('M-Pesa STK initiation failed:', error.message);
    res.status(502).json({ error: { code: 'PAYMENT_FAILED', message: 'M-Pesa could not start the payment request' } });
  }
});

function callbackItems(callback) {
  const items = callback?.CallbackMetadata?.Item;
  return Object.fromEntries((Array.isArray(items) ? items : []).map(item => [item.Name, item.Value]));
}

function completePayment(payment, receipt, amount) {
  const db = getDb();
  const plan = db.prepare('SELECT * FROM subscription_plans WHERE plan_id = ?').get(payment.plan_id);
  const user = db.prepare('SELECT id, verified FROM users WHERE id = ?').get(payment.user_id);
  if (!plan || !user?.verified) throw new Error('Payment no longer qualifies for entitlement');

  const active = db.prepare(`
    SELECT expires_at FROM landlord_entitlements
    WHERE user_id = ? AND category = ? AND status = 'active' AND datetime(expires_at) > datetime('now')
  `).get(payment.user_id, plan.category);
  const started = active?.expires_at && new Date(active.expires_at) > new Date()
    ? new Date(active.expires_at)
    : new Date();
  const expires = new Date(started.getTime() + plan.billing_period_days * 86400000);
  const subscriptionId = uuid();
  db.prepare(`
    UPDATE subscriptions SET status = 'expired', updated_at = datetime('now')
    WHERE user_id = ? AND plan_id = ? AND status = 'active'
  `).run(payment.user_id, plan.plan_id);
  db.prepare(`
    INSERT INTO subscriptions
      (id, user_id, plan_id, status, amount_kes, started_at, expires_at, payment_ref, created_at, updated_at)
    VALUES (?, ?, ?, 'active', ?, ?, ?, ?, datetime('now'), datetime('now'))
  `).run(subscriptionId, payment.user_id, plan.plan_id, amount, started.toISOString(), expires.toISOString(), receipt);
  db.prepare(`
    INSERT INTO landlord_entitlements
      (id, user_id, category, status, started_at, expires_at, renewal_at, created_at, updated_at)
    VALUES (?, ?, ?, 'active', ?, ?, ?, datetime('now'), datetime('now'))
    ON CONFLICT(user_id, category) DO UPDATE SET
      status = 'active', started_at = excluded.started_at, expires_at = excluded.expires_at,
      renewal_at = excluded.renewal_at, updated_at = datetime('now')
  `).run(uuid(), payment.user_id, plan.category, started.toISOString(), expires.toISOString(), expires.toISOString());
  db.prepare(`
    UPDATE payments SET status = 'completed', subscription_id = ?, provider_transaction_id = ?,
      provider_result_code = '0', processed_at = datetime('now'),
      metadata = ?, updated_at = datetime('now')
    WHERE id = ? AND status = 'pending' AND processed_at IS NULL
  `).run(subscriptionId, receipt, JSON.stringify({ amount }), payment.id);
}

router.post('/payments/mpesa/callback', (req, res) => {
  const acknowledge = () => res.json({ ResultCode: 0, ResultDesc: 'Accepted' });
  if (process.env.MPESA_CALLBACK_SECRET &&
      req.query.token !== process.env.MPESA_CALLBACK_SECRET) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Invalid callback token' } });
  }
  if (process.env.NODE_ENV === 'production' && !process.env.MPESA_CALLBACK_SECRET) {
    return res.status(503).json({ error: { code: 'PROVIDER_NOT_CONFIGURED', message: 'Callback protection is not configured' } });
  }

  try {
    const callback = req.body?.Body?.stkCallback;
    const checkoutRequestId = callback?.CheckoutRequestID;
    const resultCode = Number(callback?.ResultCode);
    if (!checkoutRequestId || !Number.isInteger(resultCode)) {
      console.warn('Rejected malformed M-Pesa callback');
      return acknowledge();
    }

    const db = getDb();
    const payment = db.prepare(`
      SELECT * FROM payments WHERE provider_ref = ? AND status = 'pending' AND processed_at IS NULL
    `).get(checkoutRequestId);
    if (!payment) return acknowledge();

    const items = callbackItems(callback);
    const amount = Number(items.Amount);
    const receipt = items.MpesaReceiptNumber;
    const transaction = db.transaction(() => {
      const current = db.prepare('SELECT * FROM payments WHERE id = ?').get(payment.id);
      if (!current || current.status !== 'pending' || current.processed_at) return;
      if (resultCode === 0 && receipt && Number.isFinite(amount) && amount === payment.amount_kes) {
        completePayment(payment, receipt, amount);
      } else {
        db.prepare(`
          UPDATE payments SET status = 'failed', provider_result_code = ?, processed_at = datetime('now'),
            metadata = ?, updated_at = datetime('now')
          WHERE id = ? AND status = 'pending' AND processed_at IS NULL
        `).run(String(resultCode), JSON.stringify({ failure: resultCode === 0 ? 'amount_or_receipt_mismatch' : 'provider_declined' }), payment.id);
      }
    });
    transaction();
  } catch (error) {
    console.error('M-Pesa callback processing failed:', error.message);
  }
  acknowledge();
});

router.get('/payments/history', authRequired, (req, res) => {
  const rows = getDb().prepare(
    'SELECT * FROM payments WHERE user_id = ? ORDER BY created_at DESC LIMIT 50'
  ).all(req.user.id);
  res.json({
    data: rows.map(payment => ({
      id: payment.id,
      planId: payment.plan_id,
      amountKes: payment.amount_kes,
      method: payment.method,
      reference: payment.reference,
      status: payment.status,
      createdAt: payment.created_at
    }))
  });
});

module.exports = router;
