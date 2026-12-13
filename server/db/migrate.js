/**
 * SQLite schema migration for NyumbaConnect
 */
const path = require('path');
const fs = require('fs');
const Database = require('better-sqlite3');

const dataDir = path.join(__dirname, '../../data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const dbPath = process.env.DATABASE_PATH || path.join(dataDir, 'nyumbaconnect.db');
const db = new Database(dbPath);

db.pragma('journal_mode = WAL');
db.pragma('foreign_keys = ON');

db.exec(`
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL UNIQUE,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK(role IN ('landlord','seeker','admin')),
  account_type TEXT,
  business_name TEXT,
  location TEXT,
  photo_url TEXT,
  verified INTEGER DEFAULT 0,
  email_verified INTEGER DEFAULT 0,
  phone_verified INTEGER DEFAULT 0,
  suspended INTEGER DEFAULT 0,
  show_phone INTEGER DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL,
  status TEXT NOT NULL CHECK(status IN ('active','expired','cancelled','pending')),
  amount_kes INTEGER NOT NULL,
  started_at TEXT,
  expires_at TEXT,
  payment_ref TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_subscriptions_user ON subscriptions(user_id);
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);

CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  subscription_id TEXT REFERENCES subscriptions(id),
  plan_id TEXT NOT NULL,
  amount_kes INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'mpesa',
  reference TEXT,
  provider_ref TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending','completed','failed','cancelled')),
  metadata TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY,
  landlord_id TEXT NOT NULL REFERENCES users(id),
  title TEXT NOT NULL,
  description TEXT,
  purpose TEXT NOT NULL CHECK(purpose IN ('rent','sale','short')),
  type TEXT NOT NULL,
  county TEXT NOT NULL,
  town TEXT,
  estate TEXT,
  street TEXT,
  address_notes TEXT,
  bedrooms INTEGER,
  bathrooms INTEGER,
  toilets INTEGER,
  size REAL,
  size_unit TEXT DEFAULT 'sqft',
  floor_number INTEGER,
  floors INTEGER,
  furnished INTEGER DEFAULT 0,
  price INTEGER NOT NULL,
  deposit INTEGER,
  service_charge INTEGER,
  negotiable INTEGER DEFAULT 0,
  amenities TEXT DEFAULT '[]',
  status TEXT NOT NULL DEFAULT 'draft'
    CHECK(status IN ('draft','pending','published','rejected','unavailable','occupied','sold','expired')),
  verified INTEGER DEFAULT 0,
  availability_date TEXT,
  views INTEGER DEFAULT 0,
  cover_image TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_properties_landlord ON properties(landlord_id);
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_county ON properties(county);
CREATE INDEX IF NOT EXISTS idx_properties_purpose ON properties(purpose);
CREATE INDEX IF NOT EXISTS idx_properties_type ON properties(type);
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(price);

CREATE TABLE IF NOT EXISTS property_images (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL,
  sort_order INTEGER DEFAULT 0,
  is_cover INTEGER DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_property_images_property ON property_images(property_id);

CREATE TABLE IF NOT EXISTS favourites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  PRIMARY KEY (user_id, property_id)
);

CREATE TABLE IF NOT EXISTS viewings (
  id TEXT PRIMARY KEY,
  reference TEXT NOT NULL UNIQUE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  landlord_id TEXT NOT NULL REFERENCES users(id),
  seeker_id TEXT NOT NULL REFERENCES users(id),
  seeker_name TEXT NOT NULL,
  seeker_phone TEXT NOT NULL,
  seeker_email TEXT,
  preferred_date TEXT NOT NULL,
  preferred_time TEXT,
  message TEXT,
  status TEXT NOT NULL DEFAULT 'pending'
    CHECK(status IN ('pending','accepted','declined','reschedule_proposed','cancelled','completed')),
  landlord_message TEXT,
  proposed_date TEXT,
  proposed_time TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_viewings_landlord ON viewings(landlord_id);
CREATE INDEX IF NOT EXISTS idx_viewings_seeker ON viewings(seeker_id);
CREATE INDEX IF NOT EXISTS idx_viewings_property ON viewings(property_id);
CREATE INDEX IF NOT EXISTS idx_viewings_status ON viewings(status);

CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id),
  landlord_id TEXT NOT NULL REFERENCES users(id),
  seeker_id TEXT REFERENCES users(id),
  name TEXT NOT NULL,
  phone TEXT NOT NULL,
  email TEXT,
  message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new'
    CHECK(status IN ('new','read','replied','closed')),
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_enquiries_landlord ON enquiries(landlord_id);
CREATE INDEX IF NOT EXISTS idx_enquiries_seeker ON enquiries(seeker_id);

CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL,
  title TEXT NOT NULL,
  body TEXT,
  data TEXT,
  read_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX IF NOT EXISTS idx_notifications_user ON notifications(user_id);
CREATE INDEX IF NOT EXISTS idx_notifications_unread ON notifications(user_id, read_at);

CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY,
  value TEXT NOT NULL,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS location_counties (
  county_code TEXT PRIMARY KEY,
  county_name TEXT NOT NULL,
  canonical_name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE TABLE IF NOT EXISTS location_subcounties (
  subcounty_id TEXT PRIMARY KEY,
  county_code TEXT NOT NULL REFERENCES location_counties(county_code),
  name TEXT NOT NULL,
  canonical_name TEXT NOT NULL,
  aliases TEXT NOT NULL DEFAULT '[]',
  is_active INTEGER NOT NULL DEFAULT 1
);

CREATE INDEX IF NOT EXISTS idx_location_subcounties_county ON location_subcounties(county_code);
`);

function ensureColumn(table, column, definition) {
  const columns = db.prepare(`PRAGMA table_info(${table})`).all();
  if (!columns.some(item => item.name === column)) {
    db.exec(`ALTER TABLE ${table} ADD COLUMN ${column} ${definition}`);
  }
}

ensureColumn('users', 'county_code', 'TEXT');
ensureColumn('users', 'subcounty_id', 'TEXT');
ensureColumn('users', 'preferred_location', 'TEXT');
ensureColumn('users', 'property_interest', 'TEXT');
ensureColumn('users', 'identity_type', 'TEXT');
ensureColumn('users', 'identity_hash', 'TEXT');
ensureColumn('users', 'landlord_verification_status', "TEXT NOT NULL DEFAULT 'not_started'");
ensureColumn('users', 'residential_address', 'TEXT');
ensureColumn('users', 'property_authority_status', "TEXT NOT NULL DEFAULT 'not_provided'");
ensureColumn('users', 'business_registration', 'TEXT');
ensureColumn('users', 'token_version', 'INTEGER NOT NULL DEFAULT 0');
ensureColumn('users', 'google_sub', 'TEXT');
ensureColumn('properties', 'county_code', 'TEXT');
ensureColumn('properties', 'subcounty_id', 'TEXT');
ensureColumn('payments', 'provider_transaction_id', 'TEXT');
ensureColumn('payments', 'provider_result_code', 'TEXT');
ensureColumn('payments', 'processed_at', 'TEXT');

db.exec(`
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_identity_hash
  ON users(identity_hash) WHERE identity_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub
  ON users(google_sub) WHERE google_sub IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_properties_location ON properties(county_code, subcounty_id);
CREATE UNIQUE INDEX IF NOT EXISTS idx_payments_provider_ref
  ON payments(provider_ref) WHERE provider_ref IS NOT NULL;

CREATE TABLE IF NOT EXISTS landlord_entitlements (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK(category IN ('rental','sale')),
  status TEXT NOT NULL CHECK(status IN (
    'trial_active','trial_expired','pending','active','overdue','expired',
    'cancelled','payment_failed','pending_verification'
  )),
  trial_started_at TEXT,
  trial_expires_at TEXT,
  started_at TEXT,
  expires_at TEXT,
  renewal_at TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now')),
  updated_at TEXT NOT NULL DEFAULT (datetime('now')),
  UNIQUE(user_id, category)
);

CREATE INDEX IF NOT EXISTS idx_landlord_entitlements_status
  ON landlord_entitlements(user_id, status, category);

CREATE TABLE IF NOT EXISTS landlord_trial_claims (
  identity_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id),
  claimed_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS landlord_verification_history (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id),
  status TEXT NOT NULL,
  note TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY,
  actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id TEXT,
  details TEXT,
  created_at TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS subscription_plans (
  plan_id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK(category IN ('rental','sale')),
  name TEXT NOT NULL,
  amount_kes INTEGER NOT NULL CHECK(amount_kes >= 0),
  billing_period_days INTEGER NOT NULL DEFAULT 30 CHECK(billing_period_days > 0),
  active INTEGER NOT NULL DEFAULT 1,
  listing_limit INTEGER,
  updated_at TEXT NOT NULL DEFAULT (datetime('now'))
);
`);

const locations = require('../../shared/kenya-locations');
const insertCounty = db.prepare(`
  INSERT OR IGNORE INTO location_counties
    (county_code, county_name, canonical_name, aliases, is_active)
  VALUES (?, ?, ?, ?, 1)
`);
const insertSubCounty = db.prepare(`
  INSERT OR IGNORE INTO location_subcounties
    (subcounty_id, county_code, name, canonical_name, aliases, is_active)
  VALUES (?, ?, ?, ?, ?, 1)
`);
const seedLocations = db.transaction(() => {
  for (const county of locations) {
    insertCounty.run(county.code, county.name, county.canonicalName, JSON.stringify(county.aliases));
    for (const subCounty of county.subCounties) {
      insertSubCounty.run(
        subCounty.id,
        county.code,
        subCounty.name,
        subCounty.canonicalName,
        JSON.stringify(subCounty.aliases)
      );
    }
  }
});
seedLocations();

const countyByName = new Map();
for (const county of locations) {
  for (const name of [county.name, county.canonicalName, ...county.aliases]) {
    countyByName.set(name.toLocaleLowerCase('en'), county.code);
  }
}
const legacyProperties = db.prepare(
  'SELECT id, county FROM properties WHERE county_code IS NULL OR county_code = \'\''
).all();
const setCountyCode = db.prepare('UPDATE properties SET county_code = ? WHERE id = ?');
for (const property of legacyProperties) {
  const countyCode = countyByName.get(String(property.county || '').trim().toLocaleLowerCase('en'));
  if (countyCode) setCountyCode.run(countyCode, property.id);
}

const insertPlan = db.prepare(`
  INSERT OR IGNORE INTO subscription_plans
    (plan_id, category, name, amount_kes, billing_period_days, active)
  VALUES (?, ?, ?, ?, 30, 1)
`);
insertPlan.run('rental_monthly', 'rental', 'Rental landlord', 3000);
insertPlan.run('sale_monthly', 'sale', 'Property seller', 10000);

// Default settings
const insertSetting = db.prepare(
  `INSERT OR IGNORE INTO platform_settings (key, value) VALUES (?, ?)`
);
insertSetting.run('landlord_rental_price_kes', '3000');
insertSetting.run('landlord_sale_price_kes', '10000');
insertSetting.run('landlord_trial_hours', '48');
insertSetting.run('rent_price_limit_kes', '150000');
insertSetting.run('sale_price_limit_kes', '40000000');
insertSetting.run('subscription_days', '30');
insertSetting.run('grace_period_days', '3');

console.log('Migration complete:', dbPath);
db.close();