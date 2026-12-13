require('dotenv').config();
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
require('./migrate');
const { getDb } = require('./index');

const email = String(process.env.INITIAL_ADMIN_EMAIL || '').trim().toLowerCase();
const password = String(process.env.INITIAL_ADMIN_PASSWORD || '');
if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || password.length < 16) {
  throw new Error('Set INITIAL_ADMIN_EMAIL and a unique INITIAL_ADMIN_PASSWORD of at least 16 characters for one-time setup.');
}

const db = getDb();
if (db.prepare("SELECT 1 FROM users WHERE role = 'admin' LIMIT 1").get()) {
  throw new Error('An administrator already exists; bootstrap will not create another.');
}
if (db.prepare('SELECT 1 FROM users WHERE email = ? COLLATE NOCASE').get(email)) {
  throw new Error('That email address already belongs to an account.');
}

const now = new Date().toISOString();
db.prepare(`
  INSERT INTO users
    (id, full_name, email, password_hash, role, verified, email_verified, created_at, updated_at)
  VALUES (?, 'Platform Administrator', ?, ?, 'admin', 1, 1, ?, ?)
`).run(uuid(), email, bcrypt.hashSync(password, 12), now, now);
console.log(`Initial administrator created for ${email}. Remove the bootstrap credentials from the environment.`);
db.close();
