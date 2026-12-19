/**
 * PropertyConnect API server
 */
require('dotenv').config();
if (process.env.NODE_ENV === 'production' &&
    (!process.env.LANDLORD_ID_HMAC_KEY || process.env.LANDLORD_ID_HMAC_KEY.length < 32)) {
  throw new Error('LANDLORD_ID_HMAC_KEY (at least 32 characters) must be configured in production');
}
const path = require('path');
const express = require('express');
const cors = require('cors');
const rateLimit = require('express-rate-limit');

const helmet = require('helmet');
const { healthCheck, closePool } = require('./db');

const app = express();
app.set('trust proxy', 1);
const PORT = process.env.PORT || 3000;
app.disable('x-powered-by');
app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  crossOriginOpenerPolicy: { policy: 'same-origin-allow-popups' },
  contentSecurityPolicy: {
    directives: {
      'script-src': ["'self'", 'https://accounts.google.com'],
      'frame-src': ["'self'", 'https://accounts.google.com'],
      'connect-src': ["'self'", 'https://accounts.google.com']
    }
  }
}));

app.use(cors({
  credentials: true,
  origin(origin, callback) {
    const configured = process.env.CORS_ORIGIN || (
      process.env.NODE_ENV === 'production'
        ? ''
        : 'http://localhost:5173,http://127.0.0.1:5173'
    );
    const allowed = configured.split(',').map(value => value.trim()).filter(value => value && value !== '*');
    if (!origin || allowed.includes(origin)) return callback(null, true);
    return callback(new Error('Origin is not allowed by CORS policy'));
  }
}));
app.use(express.json({ limit: '2mb' }));
app.use(express.urlencoded({ extended: true }));

// Rate limit auth endpoints
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 40,
  standardHeaders: true,
  legacyHeaders: false,
  message: { error: { code: 'RATE_LIMITED', message: 'Too many requests, try again later' } }
});

// API routes
app.use('/api/auth', authLimiter, require('./routes/auth'));
app.use('/api/locations', require('./routes/locations'));
app.use('/api/settings', require('./routes/settings'));
app.use('/api/users', require('./routes/users'));
app.use('/api/properties', require('./routes/properties'));
app.use('/api/landlord/properties', (req, res, next) => {
  // alias → same as /api/properties/mine when authenticated
  req.url = '/mine' + (req.url === '/' ? '' : req.url);
  require('./routes/properties')(req, res, next);
});
app.use('/api/viewings', require('./routes/viewings'));
app.use('/api/landlord/viewings', (req, res, next) => {
  req.url = '/mine';
  require('./routes/viewings')(req, res, next);
});
app.use('/api/enquiries', require('./routes/enquiries'));
app.use('/api/landlord/enquiries', (req, res, next) => {
  req.url = '/mine';
  require('./routes/enquiries')(req, res, next);
});
app.use('/api/favourites', require('./routes/favourites'));
app.use('/api/comparisons', require('./routes/comparisons'));
app.use('/api/messaging', require('./routes/messaging'));
app.use('/api/verification', require('./routes/verification'));
app.use('/api/notifications', require('./routes/notifications'));
app.use('/api/subscriptions', require('./routes/subscriptions'));
app.use('/api/payments', require('./routes/subscriptions')); // history + callbacks mounted there
app.use('/api/landlord/dashboard', (req, res, next) => {
  req.url = '/landlord';
  require('./routes/dashboard')(req, res, next);
});
app.use('/api/seeker/dashboard', (req, res, next) => {
  req.url = '/seeker';
  require('./routes/dashboard')(req, res, next);
});
app.use('/api/admin/dashboard', (req, res, next) => {
  req.url = '/admin';
  require('./routes/dashboard')(req, res, next);
});
app.use('/api/dashboard', require('./routes/dashboard'));

// Production API compatibility alias. These routers share the same handlers,
// database queries and middleware as the canonical /api implementation.
app.use('/v1/auth', authLimiter, require('./routes/auth'));
app.use('/v1/locations', require('./routes/locations'));
app.use('/v1/settings', require('./routes/settings'));
app.use('/v1/users', require('./routes/users'));
app.use('/v1/properties', require('./routes/properties'));
app.use('/v1/landlord/properties', (req, res, next) => {
  req.url = '/mine' + (req.url === '/' ? '' : req.url);
  require('./routes/properties')(req, res, next);
});
app.use('/v1/viewings', require('./routes/viewings'));
app.use('/v1/enquiries', require('./routes/enquiries'));
app.use('/v1/favourites', require('./routes/favourites'));
app.use('/v1/comparisons', require('./routes/comparisons'));
app.use('/v1/messaging', require('./routes/messaging'));
app.use('/v1/verification', require('./routes/verification'));
app.use('/v1/notifications', require('./routes/notifications'));
app.use('/v1/subscriptions', require('./routes/subscriptions'));
app.use('/v1/payments', require('./routes/subscriptions'));
app.use('/v1/dashboard', require('./routes/dashboard'));

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'propertyconnect', time: new Date().toISOString() });
});
app.get('/api/ready', async (_req, res) => {
  try {
    await healthCheck();
    res.json({ ok: true, service: 'propertyconnect', database: 'connected', environment: process.env.NODE_ENV || 'development' });
  } catch {
    res.status(503).json({ ok: false, service: 'propertyconnect', database: 'unavailable' });
  }
});
app.get('/v1/health', (_req, res) => res.redirect(307, '/api/health'));
app.get('/v1/ready', (_req, res) => res.redirect(307, '/api/ready'));

// Uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../storage/uploads')));

app.use((req, _res, next) => {
  const error = new Error('Route not found');
  error.status = 404;
  error.code = 'NOT_FOUND';
  next(error);
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error('Request failed:', {
    code: err.code || 'UNKNOWN',
    message: err.message || 'No error message',
    table: err.table || undefined,
    schema: err.schema || undefined,
    file: err.file || undefined,
    line: err.line || undefined,
    routine: err.routine || undefined
  });
  if (err instanceof multer.MulterError || err.message?.includes('Only JPEG')) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.message } });
  }
  const status = Number.isInteger(err.status) && err.status < 500 ? err.status : 500;
  if (status < 500) {
    return res.status(status).json({
      error: {
        code: status === 404 ? 'NOT_FOUND' : status === 400 ? 'VALIDATION_ERROR' : 'REQUEST_ERROR',
        message: status === 404 ? 'Endpoint not found' : err.message
      }
    });
  }
  if (!String(process.env.DATABASE_URL || '').trim() ||
      err.message?.includes('DATABASE_URL is not configured') ||
      err.message?.includes('DIRECT_DATABASE_URL or DATABASE_URL is not configured') ||
      ['57P01', '57P03', '28P01', '3D000', 'ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET'].includes(err.code) ||
      String(err.code || '').startsWith('08')) {
    return res.status(503).json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Account service is temporarily unavailable because the database is not configured or reachable' } });
  }
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Internal server error' } });
});

// multer ref for error handler
const multer = require('multer');

let server;
if (require.main === module) {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`PropertyConnect listening on port ${PORT}`);
  });
  async function shutdown(signal) {
    console.log(`Shutdown requested: ${signal}`);
    server.close(async () => {
      await closePool();
      process.exit(0);
    });
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

module.exports = app;