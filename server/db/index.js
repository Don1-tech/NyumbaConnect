const { Pool } = require('pg');

let pool = null;

function connectionConfig() {
  const connectionString = process.env.DATABASE_URL || '';
  if (!connectionString) return null;

  const isNeon = /neon\.tech/i.test(connectionString);
  return {
    connectionString,
    ssl: connectionString.includes('sslmode=disable')
      ? false
      : (isNeon || process.env.NODE_ENV === 'production' ? { rejectUnauthorized: true } : undefined),
    max: Number(process.env.DB_POOL_MAX || 10),
    idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS || 30000),
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10000),
    statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS || 30000),
    query_timeout: Number(process.env.DB_QUERY_TIMEOUT_MS || 30000)
  };
}

function getPool() {
  if (pool) return pool;
  const config = connectionConfig();
  if (!config) throw new Error('DATABASE_URL is not configured');
  pool = new Pool(config);
  pool.on('error', error => {
    console.error('Unexpected PostgreSQL pool error', { code: error.code || 'UNKNOWN' });
  });
  return pool;
}

function getDb() {
  return getPool();
}

async function query(text, params = []) {
  return getPool().query(text, params);
}

async function withTransaction(work) {
  const client = await getPool().connect();
  try {
    await client.query('BEGIN');
    const result = await work(client);
    await client.query('COMMIT');
    return result;
  } catch (error) {
    await client.query('ROLLBACK');
    throw error;
  } finally {
    client.release();
  }
}

async function healthCheck() {
  await query('SELECT 1');
}

async function closePool() {
  if (!pool) return;
  await pool.end();
  pool = null;
}

module.exports = { getPool, getDb, query, withTransaction, healthCheck, closePool };
