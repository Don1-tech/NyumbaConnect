const { Pool } = require('pg');

let pool = null;
let directPool = null;

function connectionConfig({ direct = false } = {}) {
  const connectionString = direct
    ? (process.env.DIRECT_DATABASE_URL || process.env.DATABASE_URL || '')
    : (process.env.DATABASE_URL || '');

  if (!connectionString) {
    throw new Error(
      direct
        ? 'DIRECT_DATABASE_URL or DATABASE_URL is not configured'
        : 'DATABASE_URL is not configured'
    );
  }

  const isNeon = /neon\.tech/i.test(connectionString);

  return {
    connectionString,
    ssl: connectionString.includes('sslmode=disable')
      ? false
      : (isNeon || process.env.NODE_ENV === 'production'
          ? { rejectUnauthorized: true }
          : undefined),
    max: Number(process.env.DB_POOL_MAX || 10),
    idleTimeoutMillis: Number(process.env.DB_IDLE_TIMEOUT_MS || 30000),
    connectionTimeoutMillis: Number(process.env.DB_CONNECT_TIMEOUT_MS || 10000),
    statement_timeout: Number(process.env.DB_STATEMENT_TIMEOUT_MS || 30000),
    query_timeout: Number(process.env.DB_QUERY_TIMEOUT_MS || 30000)
  };
}

function createPool(config) {
  const instance = new Pool(config);

  instance.on('error', error => {
    console.error('Unexpected PostgreSQL pool error', {
      code: error.code || 'UNKNOWN'
    });
  });

  return instance;
}

function getPool() {
  if (!pool) {
    pool = createPool(connectionConfig());
  }

  return pool;
}

function getDirectPool() {
  if (!directPool) {
    directPool = createPool(connectionConfig({ direct: true }));
  }

  return directPool;
}

function getDb() {
  return getPool();
}

async function query(text, params = [], options = {}) {
  const selectedPool = options.direct ? getDirectPool() : getPool();
  return selectedPool.query(text, params);
}

async function withTransaction(work, options = {}) {
  const selectedPool = options.direct ? getDirectPool() : getPool();
  const client = await selectedPool.connect();

  try {
    await client.query('BEGIN');

    const result = await work(client);

    await client.query('COMMIT');
    return result;
  } catch (error) {
    try {
      await client.query('ROLLBACK');
    } catch (rollbackError) {
      console.error('PostgreSQL rollback failed', {
        code: rollbackError.code || 'UNKNOWN'
      });
    }

    throw error;
  } finally {
    client.release();
  }
}

async function healthCheck() {
  const result = await query(
    'SELECT 1 AS database_connected'
  );

  return result.rows[0];
}

async function closePool() {
  const pools = [pool, directPool].filter(Boolean);

  pool = null;
  directPool = null;

  await Promise.all(
    pools.map(instance => instance.end())
  );
}

module.exports = {
  getPool,
  getDirectPool,
  getDb,
  query,
  withTransaction,
  healthCheck,
  closePool
};
