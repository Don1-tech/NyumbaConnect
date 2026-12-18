require('dotenv').config();
const fs = require('fs');
const path = require('path');
const { getDirectPool, closePool } = require('./index');
const locations = require('../config/kenya-locations');

const schema = `
CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  full_name TEXT NOT NULL,
  email TEXT NOT NULL,
  phone TEXT,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('landlord','seeker','admin')),
  account_type TEXT,
  business_name TEXT,
  location TEXT,
  photo_url TEXT,
  county_code TEXT,
  subcounty_id TEXT,
  preferred_location TEXT,
  property_interest TEXT,
  identity_type TEXT,
  identity_hash TEXT,
  landlord_verification_status TEXT NOT NULL DEFAULT 'not_started',
  residential_address TEXT,
  property_authority_status TEXT NOT NULL DEFAULT 'not_provided',
  business_registration TEXT,
  token_version INTEGER NOT NULL DEFAULT 0,
  google_sub TEXT,
  verified BOOLEAN NOT NULL DEFAULT FALSE,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  show_phone BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_email_lower ON users (LOWER(email));
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_identity_hash ON users(identity_hash) WHERE identity_hash IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS idx_users_google_sub ON users(google_sub) WHERE google_sub IS NOT NULL;
CREATE INDEX IF NOT EXISTS idx_users_phone ON users(phone);
CREATE INDEX IF NOT EXISTS idx_users_role ON users(role);

CREATE TABLE IF NOT EXISTS email_verification_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS password_reset_tokens (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token TEXT NOT NULL UNIQUE, expires_at TIMESTAMPTZ NOT NULL,
  used_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS refresh_tokens (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TIMESTAMPTZ NOT NULL,
  revoked_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_refresh_tokens_user ON refresh_tokens(user_id,expires_at);
CREATE TABLE IF NOT EXISTS subscription_plans (
  plan_id TEXT PRIMARY KEY,
  category TEXT NOT NULL CHECK(category IN ('rental','sale','legacy')),
  name TEXT NOT NULL,
  amount_kes INTEGER NOT NULL CHECK(amount_kes >= 0),
  billing_period_days INTEGER NOT NULL DEFAULT 30 CHECK(billing_period_days > 0),
  active BOOLEAN NOT NULL DEFAULT TRUE,
  listing_limit INTEGER,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS subscriptions (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  plan_id TEXT NOT NULL REFERENCES subscription_plans(plan_id),
  status TEXT NOT NULL CHECK(status IN ('trial_active','trial_expired','pending','active','overdue','expired','cancelled','payment_failed','pending_verification')),
  amount_kes INTEGER NOT NULL,
  started_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, payment_ref TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
ALTER TABLE subscriptions DROP CONSTRAINT IF EXISTS subscriptions_status_check;
ALTER TABLE subscriptions
  ADD CONSTRAINT subscriptions_status_check
  CHECK (status IN (
    'trial_active',
    'trial_expired',
    'pending',
    'active',
    'overdue',
    'expired',
    'cancelled',
    'payment_failed',
    'pending_verification'
  ));
CREATE INDEX IF NOT EXISTS idx_subscriptions_status ON subscriptions(status);
CREATE INDEX IF NOT EXISTS idx_subscriptions_expiry ON subscriptions(expires_at);
CREATE TABLE IF NOT EXISTS payments (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  subscription_id TEXT REFERENCES subscriptions(id),
  plan_id TEXT NOT NULL REFERENCES subscription_plans(plan_id),
  amount_kes INTEGER NOT NULL,
  method TEXT NOT NULL DEFAULT 'mpesa',
  reference TEXT, provider_ref TEXT, provider_transaction_id TEXT,
  provider_result_code TEXT,
  status TEXT NOT NULL CHECK(status IN ('pending','completed','failed','cancelled')),
  metadata JSONB, processed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_payments_reference ON payments(reference);
CREATE INDEX IF NOT EXISTS idx_payments_provider_ref ON payments(provider_ref);
CREATE INDEX IF NOT EXISTS idx_payments_provider_transaction ON payments(provider_transaction_id);

CREATE TABLE IF NOT EXISTS location_counties (
  county_code TEXT PRIMARY KEY, county_name TEXT NOT NULL, canonical_name TEXT NOT NULL,
  aliases JSONB NOT NULL DEFAULT '[]'::jsonb, is_active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE TABLE IF NOT EXISTS location_subcounties (
  subcounty_id TEXT PRIMARY KEY, county_code TEXT NOT NULL REFERENCES location_counties(county_code),
  name TEXT NOT NULL, canonical_name TEXT NOT NULL,
  aliases JSONB NOT NULL DEFAULT '[]'::jsonb, is_active BOOLEAN NOT NULL DEFAULT TRUE
);
CREATE INDEX IF NOT EXISTS idx_location_subcounties_county ON location_subcounties(county_code);

CREATE TABLE IF NOT EXISTS properties (
  id TEXT PRIMARY KEY, landlord_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title TEXT NOT NULL, description TEXT,
  purpose TEXT NOT NULL CHECK(purpose IN ('rent','sale','short')),
  type TEXT NOT NULL,
  county TEXT NOT NULL, county_code TEXT REFERENCES location_counties(county_code),
  town TEXT, estate TEXT, street TEXT, address_notes TEXT,
  subcounty_id TEXT REFERENCES location_subcounties(subcounty_id),
  bedrooms INTEGER, bathrooms INTEGER, toilets INTEGER, size NUMERIC,
  size_unit TEXT DEFAULT 'sqft', floor_number INTEGER, floors INTEGER,
  furnished BOOLEAN DEFAULT FALSE, price INTEGER NOT NULL CHECK(price >= 0),
  deposit INTEGER, service_charge INTEGER, negotiable BOOLEAN DEFAULT FALSE,
  amenities JSONB DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'draft',
  verified BOOLEAN DEFAULT FALSE, availability_date DATE, views INTEGER DEFAULT 0,
  cover_image TEXT, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_properties_owner ON properties(landlord_id);
CREATE INDEX IF NOT EXISTS idx_properties_purpose ON properties(purpose);
CREATE INDEX IF NOT EXISTS idx_properties_status ON properties(status);
CREATE INDEX IF NOT EXISTS idx_properties_county ON properties(county_code);
CREATE INDEX IF NOT EXISTS idx_properties_subcounty ON properties(subcounty_id);
CREATE INDEX IF NOT EXISTS idx_properties_price ON properties(price);
CREATE INDEX IF NOT EXISTS idx_properties_created ON properties(created_at DESC);
CREATE TABLE IF NOT EXISTS property_images (
  id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  url TEXT NOT NULL, sort_order INTEGER DEFAULT 0, is_cover BOOLEAN DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS favourites (
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), PRIMARY KEY(user_id,property_id)
);
CREATE TABLE IF NOT EXISTS viewings (
  id TEXT PRIMARY KEY, reference TEXT NOT NULL UNIQUE,
  property_id TEXT NOT NULL REFERENCES properties(id),
  landlord_id TEXT NOT NULL REFERENCES users(id),
  seeker_id TEXT NOT NULL REFERENCES users(id),
  seeker_name TEXT NOT NULL, seeker_phone TEXT NOT NULL, seeker_email TEXT,
  preferred_date DATE NOT NULL, preferred_time TEXT, message TEXT,
  status TEXT NOT NULL DEFAULT 'pending',
  landlord_message TEXT, proposed_date DATE, proposed_time TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_viewings_landlord ON viewings(landlord_id);
CREATE INDEX IF NOT EXISTS idx_viewings_seeker ON viewings(seeker_id);
CREATE TABLE IF NOT EXISTS enquiries (
  id TEXT PRIMARY KEY, property_id TEXT NOT NULL REFERENCES properties(id),
  landlord_id TEXT NOT NULL REFERENCES users(id),
  seeker_id TEXT REFERENCES users(id),
  name TEXT NOT NULL, phone TEXT NOT NULL, email TEXT, message TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'new',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_enquiries_owner ON enquiries(landlord_id);
CREATE TABLE IF NOT EXISTS notifications (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  type TEXT NOT NULL, title TEXT NOT NULL, body TEXT, data JSONB,
  read_at TIMESTAMPTZ, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_notifications_recipient ON notifications(user_id,read_at);
CREATE TABLE IF NOT EXISTS platform_settings (
  key TEXT PRIMARY KEY, value TEXT NOT NULL,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS landlord_entitlements (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  category TEXT NOT NULL CHECK(category IN ('rental','sale')),
  status TEXT NOT NULL,
  trial_started_at TIMESTAMPTZ, trial_expires_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ, expires_at TIMESTAMPTZ, renewal_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(), updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE(user_id,category)
);
CREATE TABLE IF NOT EXISTS landlord_trial_claims (
  identity_hash TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id),
  claimed_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS landlord_verification_history (
  id TEXT PRIMARY KEY, user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  actor_id TEXT REFERENCES users(id), status TEXT NOT NULL, note TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS admin_audit_log (
  id TEXT PRIMARY KEY, actor_id TEXT REFERENCES users(id),
  action TEXT NOT NULL, target_type TEXT NOT NULL, target_id TEXT,
  details JSONB, created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS comparisons (
  user_id TEXT NOT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(user_id,property_id)
);

CREATE TABLE IF NOT EXISTS notification_preferences (
  user_id TEXT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  email_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  push_enabled BOOLEAN NOT NULL DEFAULT TRUE,
  marketing_enabled BOOLEAN NOT NULL DEFAULT FALSE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS conversations (
  id TEXT PRIMARY KEY,
  property_id TEXT REFERENCES properties(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS conversation_participants (
  conversation_id TEXT NOT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  joined_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  PRIMARY KEY(conversation_id,user_id)
);
CREATE TABLE IF NOT EXISTS messages (
  id TEXT PRIMARY KEY,
  conversation_id TEXT NOT NULL REFERENCES conversations(id) ON DELETE CASCADE,
  sender_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  body TEXT NOT NULL,
  read_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_messages_conversation ON messages(conversation_id,created_at);

CREATE TABLE IF NOT EXISTS advertiser_verifications (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  reviewer_id TEXT REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE TABLE IF NOT EXISTS property_verifications (
  id TEXT PRIMARY KEY,
  property_id TEXT NOT NULL REFERENCES properties(id) ON DELETE CASCADE,
  status TEXT NOT NULL DEFAULT 'pending',
  note TEXT,
  reviewer_id TEXT REFERENCES users(id),
  reviewed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS idx_property_verifications_property ON property_verifications(property_id);
`;

async function migrate() {
  const connectionString = process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL;
  if (!connectionString) throw new Error('DATABASE_URL or DIRECT_DATABASE_URL is required');
  const pool = getDirectPool();
  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    await client.query(schema);
    await client.query('INSERT INTO subscription_plans(plan_id,category,name,amount_kes,billing_period_days,active) VALUES($1,$2,$3,$4,$5,$6),($7,$8,$9,$10,$11,$12) ON CONFLICT(plan_id) DO NOTHING',
      ['rental_monthly','rental','Rental landlord',3000,30,true,'sale_monthly','sale','Property seller',10000,30,true]);

    await client.query(
      'INSERT INTO subscription_plans(plan_id,category,name,amount_kes,billing_period_days,active) VALUES($1,$2,$3,$4,$5,$6),($7,$8,$9,$10,$11,$12) ON CONFLICT(plan_id) DO NOTHING',
      ['landlord_monthly','legacy','Legacy landlord plan',1000,30,false,
       'seeker_monthly','legacy','Legacy seeker plan',200,30,false]
    );
    for (const county of locations) {
      await client.query(
        'INSERT INTO location_counties(county_code,county_name,canonical_name,aliases,is_active) VALUES($1,$2,$3,$4,true) ON CONFLICT(county_code) DO NOTHING',
        [county.code, county.name, county.canonicalName, JSON.stringify(county.aliases)]
      );
      for (const sub of county.subCounties) {
        await client.query(
          'INSERT INTO location_subcounties(subcounty_id,county_code,name,canonical_name,aliases,is_active) VALUES($1,$2,$3,$4,$5,true) ON CONFLICT(subcounty_id) DO NOTHING',
          [sub.id, county.code, sub.name, sub.canonicalName, JSON.stringify(sub.aliases)]
        );
      }
    }
    const settings = {
      landlord_rental_price_kes: '3000', landlord_sale_price_kes: '10000',
      landlord_trial_hours: '48', rent_price_limit_kes: '150000',
      sale_price_limit_kes: '40000000', subscription_days: '30', grace_period_days: '3'
    };
    for (const [key,value] of Object.entries(settings)) {
      await client.query('INSERT INTO platform_settings(key,value) VALUES($1,$2) ON CONFLICT(key) DO NOTHING',[key,value]);
    }
    await client.query('COMMIT');
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
  console.log('PostgreSQL migration complete');
}

if (require.main === module) {
  migrate().catch(error => {
    console.error('Migration failed:', error.message);
    process.exitCode = 1;
  }).finally(closePool);
}

module.exports = migrate;
