require('dotenv').config();
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { withTransaction, closePool, query } = require('../server/db');

const sourcePath = process.env.SQLITE_SOURCE_PATH ||
  path.join(__dirname, '..', 'data', 'nyumbaconnect.db');

function dumpSqlite() {
  if (!fs.existsSync(sourcePath)) throw new Error(`SQLite source not found: ${sourcePath}`);
  const script = path.join(__dirname, 'sqlite-to-json.py');
  const result = spawnSync('python', [script, sourcePath], { encoding: 'utf8', maxBuffer: 50 * 1024 * 1024 });
  if (result.status !== 0) throw new Error(result.stderr || 'Python SQLite export failed');
  return JSON.parse(result.stdout);
}

async function insertMany(client, table, rows, columns, mapRow) {
  let imported = 0;
  let duplicates = 0;
  for (const row of rows) {
    const values = mapRow(row);
    const placeholders = columns.map((_, i) => `$${i + 1}`).join(',');
    const result = await client.query(
      `INSERT INTO ${table}(${columns.join(',')}) VALUES(${placeholders}) ON CONFLICT DO NOTHING`,
      values
    );
    if (result.rowCount) imported++;
    else duplicates++;
  }
  return { imported, duplicates };
}

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DIRECT_DATABASE_URL) {
    throw new Error('DATABASE_URL or DIRECT_DATABASE_URL is required');
  }
  const dump = dumpSqlite();
  const report = {
    source: sourcePath,
    sourceCounts: dump.counts,
    imported: {},
    duplicates: {},
    failed: {},
    skipped: {},
    finalCounts: {}
  };

  await withTransaction(async client => {
    const run = async (table, rows, columns, mapRow) => {
      report.imported[table] = 0;
      report.duplicates[table] = 0;
      report.failed[table] = 0;
      report.skipped[table] = 0;
      for (const row of rows) {
        try {
          const values = mapRow(row);
          const placeholders = columns.map((_, i) => `$${i + 1}`).join(',');
          const result = await client.query(
            `INSERT INTO ${table}(${columns.join(',')}) VALUES(${placeholders}) ON CONFLICT DO NOTHING`,
            values
          );
          if (result.rowCount) report.imported[table]++;
          else report.duplicates[table]++;
        } catch (error) {
          report.failed[table]++;
        }
      }
    };

    await run('users', dump.tables.users || [], [
      'id','full_name','email','phone','password_hash','role','account_type','business_name','location',
      'photo_url','county_code','subcounty_id','preferred_location','property_interest','identity_type',
      'identity_hash','landlord_verification_status','residential_address','property_authority_status',
      'business_registration','token_version','google_sub','verified','email_verified','phone_verified',
      'suspended','show_phone','created_at','updated_at'
    ], r => [
      r.id,r.full_name,r.email,r.phone,r.password_hash,r.role,r.account_type,r.business_name,r.location,
      r.photo_url,r.county_code,r.subcounty_id,r.preferred_location,r.property_interest,r.identity_type,
      r.identity_hash,r.landlord_verification_status || 'not_started',r.residential_address,
      r.property_authority_status || 'not_provided',r.business_registration,r.token_version || 0,r.google_sub,
      !!r.verified,!!r.email_verified,!!r.phone_verified,!!r.suspended,r.show_phone == null ? true : !!r.show_phone,
      r.created_at,r.updated_at
    ]);

    await run('subscriptions', dump.tables.subscriptions || [], [
      'id','user_id','plan_id','status','amount_kes','started_at','expires_at','payment_ref','created_at','updated_at'
    ], r => [r.id,r.user_id,r.plan_id,r.status,r.amount_kes,r.started_at,r.expires_at,r.payment_ref,r.created_at,r.updated_at]);

    await run('payments', dump.tables.payments || [], [
      'id','user_id','subscription_id','plan_id','amount_kes','method','reference','provider_ref',
      'provider_transaction_id','provider_result_code','status','metadata','processed_at','created_at','updated_at'
    ], r => [r.id,r.user_id,r.subscription_id,r.plan_id,r.amount_kes,r.method || 'mpesa',r.reference,r.provider_ref,
      r.provider_transaction_id,r.provider_result_code,r.status,r.metadata ? JSON.parse(typeof r.metadata === 'string' ? r.metadata : '{}') : null,
      r.processed_at,r.created_at,r.updated_at]);

    await run('properties', dump.tables.properties || [], [
      'id','landlord_id','title','description','purpose','type','county','county_code','town','estate','street',
      'address_notes','subcounty_id','bedrooms','bathrooms','toilets','size','size_unit','floor_number','floors',
      'furnished','price','deposit','service_charge','negotiable','amenities','status','verified','availability_date',
      'views','cover_image','created_at','updated_at'
    ], r => [r.id,r.landlord_id,r.title,r.description,r.purpose,r.type,r.county,r.county_code,r.town,r.estate,r.street,
      r.address_notes,r.subcounty_id,r.bedrooms,r.bathrooms,r.toilets,r.size,r.size_unit || 'sqft',r.floor_number,r.floors,
      !!r.furnished,r.price,r.deposit,r.service_charge,!!r.negotiable,
      r.amenities ? JSON.parse(r.amenities) : [],r.status,!!r.verified,r.availability_date,r.views || 0,r.cover_image,r.created_at,r.updated_at]);

    await run('property_images', dump.tables.property_images || [], [
      'id','property_id','url','sort_order','is_cover','created_at'
    ], r => [r.id,r.property_id,r.url,r.sort_order || 0,!!r.is_cover,r.created_at]);

    await run('favourites', dump.tables.favourites || [], ['user_id','property_id','created_at'], r => [r.user_id,r.property_id,r.created_at]);
    await run('enquiries', dump.tables.enquiries || [], [
      'id','property_id','landlord_id','seeker_id','name','phone','email','message','status','created_at','updated_at'
    ], r => [r.id,r.property_id,r.landlord_id,r.seeker_id,r.name,r.phone,r.email,r.message,r.status,r.created_at,r.updated_at]);
    await run('viewings', dump.tables.viewings || [], [
      'id','reference','property_id','landlord_id','seeker_id','seeker_name','seeker_phone','seeker_email',
      'preferred_date','preferred_time','message','status','landlord_message','proposed_date','proposed_time','created_at','updated_at'
    ], r => [r.id,r.reference,r.property_id,r.landlord_id,r.seeker_id,r.seeker_name,r.seeker_phone,r.seeker_email,
      r.preferred_date,r.preferred_time,r.message,r.status,r.landlord_message,r.proposed_date,r.proposed_time,r.created_at,r.updated_at]);
    await run('notifications', dump.tables.notifications || [], [
      'id','user_id','type','title','body','data','read_at','created_at'
    ], r => [r.id,r.user_id,r.type,r.title,r.body,r.data ? JSON.parse(r.data) : null,r.read_at,r.created_at]);
    await run('platform_settings', dump.tables.platform_settings || [], ['key','value','updated_at'], r => [r.key,r.value,r.updated_at]);
  });

  for (const table of Object.keys(dump.counts)) {
    if (['sqlite_sequence'].includes(table)) continue;
    try {
      const result = await query(`SELECT COUNT(*)::int AS count FROM ${table}`);
      report.finalCounts[table] = result.rows[0].count;
    } catch {
      report.finalCounts[table] = null;
    }
  }
  fs.writeFileSync(path.join(__dirname, '..', 'data', 'sqlite-to-postgres-report.json'), JSON.stringify(report, null, 2));
  console.log(JSON.stringify(report, null, 2));
}

main().catch(error => {
  console.error('SQLite to PostgreSQL migration failed:', error.message);
  process.exitCode = 1;
}).finally(closePool);
