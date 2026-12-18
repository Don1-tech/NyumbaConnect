require('dotenv').config();

const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const { withTransaction, closePool } = require('../server/db');

const sourcePath = process.env.SQLITE_SOURCE_PATH ||
  path.join(__dirname, '..', 'database', 'propertyconnect.db');

const reportPath = path.join(
  __dirname, '..', 'database', 'sqlite-to-postgres-report.json'
);

const expectedTables = [
  'users',
  'email_verification_tokens',
  'password_reset_tokens',
  'properties',
  'property_images',
  'subscriptions',
  'payments',
  'favourites',
  'enquiries',
  'viewings',
  'notifications',
  'platform_settings'
];

function parseJson(value, fallback = null) {
  if (value === null || value === undefined || value === '') {
    return fallback === null ? null : JSON.stringify(fallback);
  }

  try {
    const parsed = typeof value === 'object'
      ? value
      : JSON.parse(value);

    return JSON.stringify(parsed);
  } catch {
    throw new Error('Invalid JSON value encountered during import.');
  }
}

function dumpSqlite() {
  if (!fs.existsSync(sourcePath)) {
    throw new Error(`SQLite source not found: ${sourcePath}`);
  }

  const script = path.join(__dirname, 'sqlite-to-json.py');

  const result = spawnSync(
    'python',
    [script, sourcePath],
    {
      encoding: 'utf8',
      maxBuffer: 50 * 1024 * 1024
    }
  );

  if (result.error) throw result.error;

  if (result.status !== 0) {
    throw new Error(result.stderr || 'SQLite export failed.');
  }

  const dump = JSON.parse(result.stdout);

  for (const table of expectedTables) {
    if (!Object.prototype.hasOwnProperty.call(dump.tables || {}, table)) {
      throw new Error(`Expected SQLite table missing: ${table}`);
    }

    if (!Array.isArray(dump.tables[table])) {
      throw new Error(`Invalid exported table data: ${table}`);
    }
  }

  return dump;
}

function columnsFor(table) {
  const definitions = {
    users: [
      'id','full_name','email','phone','password_hash','role',
      'account_type','business_name','location','photo_url',
      'county_code','subcounty_id','preferred_location',
      'property_interest','identity_type','identity_hash',
      'landlord_verification_status','residential_address',
      'property_authority_status','business_registration',
      'token_version','google_sub','verified','email_verified',
      'phone_verified','suspended','show_phone','created_at','updated_at'
    ],

    email_verification_tokens: [
      'id','user_id','token','expires_at','used_at','created_at'
    ],

    password_reset_tokens: [
      'id','user_id','token','expires_at','used_at','created_at'
    ],

    properties: [
      'id','landlord_id','title','description','purpose','type',
      'county','county_code','town','estate','street','address_notes',
      'subcounty_id','bedrooms','bathrooms','toilets','size','size_unit',
      'floor_number','floors','furnished','price','deposit',
      'service_charge','negotiable','amenities','status','verified',
      'availability_date','views','cover_image','created_at','updated_at'
    ],

    property_images: [
      'id','property_id','url','sort_order','is_cover','created_at'
    ],

    subscriptions: [
      'id','user_id','plan_id','status','amount_kes',
      'started_at','expires_at','payment_ref','created_at','updated_at'
    ],

    payments: [
      'id','user_id','subscription_id','plan_id','amount_kes',
      'method','reference','provider_ref','provider_transaction_id',
      'provider_result_code','status','metadata','processed_at',
      'created_at','updated_at'
    ],

    favourites: [
      'user_id','property_id','created_at'
    ],

    enquiries: [
      'id','property_id','landlord_id','seeker_id','name','phone',
      'email','message','status','created_at','updated_at'
    ],

    viewings: [
      'id','reference','property_id','landlord_id','seeker_id',
      'seeker_name','seeker_phone','seeker_email','preferred_date',
      'preferred_time','message','status','landlord_message',
      'proposed_date','proposed_time','created_at','updated_at'
    ],

    notifications: [
      'id','user_id','type','title','body','data','read_at','created_at'
    ],

    platform_settings: [
      'key','value','updated_at'
    ]
  };

  return definitions[table];
}

function mapRow(table, r) {
  switch (table) {
    case 'users':
      return [
        r.id,r.full_name,r.email,r.phone,r.password_hash,r.role,
        r.account_type,r.business_name,r.location,r.photo_url,
        null,null,null,null,null,null,
        'not_started',null,'not_provided',null,0,null,
        !!r.verified,!!r.email_verified,!!r.phone_verified,
        !!r.suspended,r.show_phone == null ? true : !!r.show_phone,
        r.created_at,r.updated_at
      ];

    case 'email_verification_tokens':
    case 'password_reset_tokens':
      return [
        r.id,r.user_id,r.token,r.expires_at,r.used_at,r.created_at
      ];

    case 'properties':
      return [
        r.id,r.landlord_id,r.title,r.description,r.purpose,r.type,
        r.county,null,r.town,r.estate,r.street,r.address_notes,
        null,r.bedrooms,r.bathrooms,r.toilets,r.size,
        r.size_unit || 'sqft',r.floor_number,r.floors,
        !!r.furnished,r.price,r.deposit,r.service_charge,
        !!r.negotiable,parseJson(r.amenities,[]),r.status,
        !!r.verified,r.availability_date,r.views || 0,
        r.cover_image,r.created_at,r.updated_at
      ];

    case 'property_images':
      return [
        r.id,r.property_id,r.url,r.sort_order || 0,
        !!r.is_cover,r.created_at
      ];

    case 'subscriptions':
      return [
        r.id,r.user_id,r.plan_id,r.status,r.amount_kes,
        r.started_at,r.expires_at,r.payment_ref,r.created_at,r.updated_at
      ];

    case 'payments':
      return [
        r.id,r.user_id,r.subscription_id,r.plan_id,r.amount_kes,
        r.method || 'mpesa',r.reference,r.provider_ref,
        null,null,r.status,parseJson(r.metadata),null,
        r.created_at,r.updated_at
      ];

    case 'favourites':
      return [r.user_id,r.property_id,r.created_at];

    case 'enquiries':
      return [
        r.id,r.property_id,r.landlord_id,r.seeker_id,r.name,r.phone,
        r.email,r.message,r.status,r.created_at,r.updated_at
      ];

    case 'viewings':
      return [
        r.id,r.reference,r.property_id,r.landlord_id,r.seeker_id,
        r.seeker_name,r.seeker_phone,r.seeker_email,r.preferred_date,
        r.preferred_time,r.message,r.status,r.landlord_message,
        r.proposed_date,r.proposed_time,r.created_at,r.updated_at
      ];

    case 'notifications':
      return [
        r.id,r.user_id,r.type,r.title,r.body,
        parseJson(r.data),r.read_at,r.created_at
      ];

    case 'platform_settings':
      return [r.key,r.value,r.updated_at];

    default:
      throw new Error(`Unsupported import table: ${table}`);
  }
}

async function main() {
  if (!process.env.DATABASE_URL && !process.env.DIRECT_DATABASE_URL) {
    throw new Error('DATABASE_URL or DIRECT_DATABASE_URL is required.');
  }

  const dump = dumpSqlite();

  const report = {
    startedAt: new Date().toISOString(),
    source: sourcePath,
    sourceCounts: {},
    imported: {},
    duplicates: {},
    skipped: {},
    finalCounts: {},
    completed: false
  };

  for (const table of expectedTables) {
    report.sourceCounts[table] = dump.counts[table];
    if (!Number.isInteger(report.sourceCounts[table])) {
      throw new Error(`Missing source row count for ${table}.`);
    }
  }

  await withTransaction(async client => {
    // Confirm that historical plans exist and have not been
    // accidentally converted into current commercial plans.
    const plans = await client.query(`
      SELECT plan_id, category, amount_kes, active
      FROM subscription_plans
      WHERE plan_id IN ('landlord_monthly','seeker_monthly')
      ORDER BY plan_id
    `);

    const planMap = new Map(plans.rows.map(row => [row.plan_id, row]));

    const landlordPlan = planMap.get('landlord_monthly');
    const seekerPlan = planMap.get('seeker_monthly');

    if (
      !landlordPlan ||
      landlordPlan.category !== 'legacy' ||
      Number(landlordPlan.amount_kes) !== 1000 ||
      landlordPlan.active !== false
    ) {
      throw new Error('Legacy landlord plan is missing or has unexpected settings.');
    }

    if (
      !seekerPlan ||
      seekerPlan.category !== 'legacy' ||
      Number(seekerPlan.amount_kes) !== 200 ||
      seekerPlan.active !== false
    ) {
      throw new Error('Legacy seeker plan is missing or has unexpected settings.');
    }

    const primaryKeyColumns = {
      users: ['id'],
      email_verification_tokens: ['id'],
      password_reset_tokens: ['id'],
      properties: ['id'],
      property_images: ['id'],
      subscriptions: ['id'],
      payments: ['id'],
      favourites: ['user_id', 'property_id'],
      enquiries: ['id'],
      viewings: ['id'],
      notifications: ['id'],
      platform_settings: ['key']
    };

    for (const table of expectedTables) {
      const rows = dump.tables[table];
      const columns = columnsFor(table);
      const conflictColumns = primaryKeyColumns[table];

      if (!conflictColumns) {
        throw new Error(`No primary-key definition for ${table}.`);
      }

      report.imported[table] = 0;
      report.duplicates[table] = 0;
      report.skipped[table] = 0;

      for (const row of rows) {
        if (
          table === 'platform_settings' &&
          ['landlord_price_kes', 'seeker_price_kes'].includes(row.key)
        ) {
          report.skipped[table]++;
          continue;
        }

        try {
          const values = mapRow(table, row);
          const placeholders = columns.map((_, i) => `$${i + 1}`).join(',');

          const sql = `
            INSERT INTO ${table} (${columns.join(',')})
            VALUES (${placeholders})
            ON CONFLICT (${conflictColumns.join(', ')}) DO NOTHING
          `;

          const result = await client.query(sql, values);

          if (result.rowCount === 1) {
            report.imported[table]++;
          } else {
            // A primary-key conflict is only a harmless duplicate
            // when every stored column matches the SQLite source row.
            const comparisonColumns = table === 'platform_settings'
              ? columns.filter(column => column !== 'updated_at')
              : columns;

            const comparisonValues = comparisonColumns.map(
              column => values[columns.indexOf(column)]
            );

            const identityChecks = comparisonColumns
              .map((column, index) =>
                `${column} IS NOT DISTINCT FROM $${index + 1}`
              )
              .join(' AND ');

            const keyConditions = conflictColumns
              .map(column => {
                const index = columns.indexOf(column);

                if (index < 0) {
                  throw new Error(
                    `Primary-key column ${column} missing from ${table}.`
                  );
                }

                return `${column} IS NOT DISTINCT FROM $${index + 1}`;
              })
              .join(' AND ');

            const existing = await client.query(
              `
                SELECT (${identityChecks}) AS identical
                FROM ${table}
                WHERE ${keyConditions}
              `,
              comparisonValues
            );

            if (
              existing.rows.length !== 1 ||
              existing.rows[0].identical !== true
            ) {
              throw new Error(
                `Conflicting existing record in ${table}. ` +
                `The primary-key record is missing or its contents differ.`
              );
            }

            report.duplicates[table]++;
          }
        } catch (error) {
          const recordId = row.id || row.key || row.user_id || 'unknown';

          throw new Error(
            `Import stopped at ${table}, record ${recordId}: ${error.message}`
          );
        }
      }
    }

    for (const table of expectedTables) {
      const result = await client.query(
        `SELECT COUNT(*)::int AS count FROM ${table}`
      );

      report.finalCounts[table] = result.rows[0].count;

      const accountedFor =
        report.imported[table] +
        report.duplicates[table] +
        report.skipped[table];

      if (accountedFor !== report.sourceCounts[table]) {
        throw new Error(
          `Source reconciliation failed for ${table}: ` +
          `${accountedFor} accounted for, ` +
          `${report.sourceCounts[table]} in SQLite.`
        );
      }
    }
  }, { direct: true });

  report.completed = true;
  report.completedAt = new Date().toISOString();

  fs.writeFileSync(reportPath, JSON.stringify(report, null, 2));

  console.log('\nSQLITE TO POSTGRESQL IMPORT REPORT');
  console.log(JSON.stringify(report, null, 2));
  console.log(`\nReport saved to: ${reportPath}`);
}

main()
  .catch(error => {
    console.error('\nSQLITE IMPORT FAILED');
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => closePool().catch(() => {}));
