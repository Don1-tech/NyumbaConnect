const express = require('express');
const { getDb } = require('../db');
const { authRequired, requireRole, hasActiveSubscription } = require('../middleware/auth');

const router = express.Router();

router.get('/landlord', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const uid = req.user.id;
  const listings = db.prepare('SELECT status, views FROM properties WHERE landlord_id = ?').all(uid);
  const total = listings.length;
  const published = listings.filter(l => l.status === 'published').length;
  const draft = listings.filter(l => l.status === 'draft').length;
  const totalViews = listings.reduce((s, l) => s + (l.views || 0), 0);
  const pendingViewings = db.prepare(
    "SELECT COUNT(*) as c FROM viewings WHERE landlord_id = ? AND status = 'pending'"
  ).get(uid).c;
  const acceptedViewings = db.prepare(
    "SELECT COUNT(*) as c FROM viewings WHERE landlord_id = ? AND status = 'accepted'"
  ).get(uid).c;
  const unreadEnquiries = db.prepare(
    "SELECT COUNT(*) as c FROM enquiries WHERE landlord_id = ? AND status = 'new'"
  ).get(uid).c;
  const unreadNotifications = db.prepare(
    'SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read_at IS NULL'
  ).get(uid).c;
  const sub = hasActiveSubscription(uid);

  res.json({
    stats: {
      totalListings: total,
      publishedListings: published,
      draftListings: draft,
      totalViews,
      pendingViewings,
      acceptedViewings,
      unreadEnquiries,
      unreadNotifications
    },
    subscription: sub ? {
      status: sub.status,
      expiresAt: sub.expires_at,
      planId: sub.plan_id
    } : null
  });
});

router.get('/seeker', authRequired, requireRole('seeker', 'admin'), (req, res) => {
  const db = getDb();
  const uid = req.user.id;
  const favourites = db.prepare('SELECT COUNT(*) as c FROM favourites WHERE user_id = ?').get(uid).c;
  const pendingViewings = db.prepare(
    "SELECT COUNT(*) as c FROM viewings WHERE seeker_id = ? AND status = 'pending'"
  ).get(uid).c;
  const acceptedViewings = db.prepare(
    "SELECT COUNT(*) as c FROM viewings WHERE seeker_id = ? AND status = 'accepted'"
  ).get(uid).c;
  const enquiries = db.prepare('SELECT COUNT(*) as c FROM enquiries WHERE seeker_id = ?').get(uid).c;
  const unreadNotifications = db.prepare(
    'SELECT COUNT(*) as c FROM notifications WHERE user_id = ? AND read_at IS NULL'
  ).get(uid).c;
  const sub = hasActiveSubscription(uid);

  res.json({
    stats: {
      favourites,
      pendingViewings,
      acceptedViewings,
      enquiries,
      unreadNotifications
    },
    subscription: sub ? {
      status: sub.status,
      expiresAt: sub.expires_at,
      planId: sub.plan_id
    } : null
  });
});

router.get('/admin', authRequired, requireRole('admin'), (req, res) => {
  const db = getDb();
  const users = db.prepare('SELECT role, COUNT(*) as c FROM users GROUP BY role').all();
  const byRole = Object.fromEntries(users.map(u => [u.role, u.c]));
  const properties = db.prepare('SELECT COUNT(*) as c FROM properties').get().c;
  const published = db.prepare("SELECT COUNT(*) as c FROM properties WHERE status='published'").get().c;
  const activeSubs = db.prepare(
    "SELECT COUNT(*) as c FROM subscriptions WHERE status='active' AND datetime(expires_at) > datetime('now')"
  ).get().c;
  const revenue = db.prepare(
    "SELECT COALESCE(SUM(amount_kes),0) as s FROM payments WHERE status='completed'"
  ).get().s;
  const viewings = db.prepare('SELECT COUNT(*) as c FROM viewings').get().c;
  const enquiries = db.prepare('SELECT COUNT(*) as c FROM enquiries').get().c;

  res.json({
    stats: {
      totalUsers: (byRole.landlord || 0) + (byRole.seeker || 0) + (byRole.admin || 0),
      landlords: byRole.landlord || 0,
      seekers: byRole.seeker || 0,
      properties,
      published,
      activeSubscriptions: activeSubs,
      revenueKes: revenue,
      viewings,
      enquiries
    }
  });
});

module.exports = router;