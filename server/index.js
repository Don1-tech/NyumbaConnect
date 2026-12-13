/**
 * NyumbaConnect API + static frontend server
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
const PORT = process.env.PORT || 3000;
app.disable('x-powered-by');
app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } }));

function browseRedirect(defaultPurpose) {
  return (req, res) => {
    const query = req.originalUrl.includes('?')
      ? new URLSearchParams(req.originalUrl.slice(req.originalUrl.indexOf('?')))
      : new URLSearchParams();
    if (defaultPurpose) query.set('purpose', defaultPurpose);
    const search = query.toString();
    res.redirect(302, `/browse.html${search ? `?${search}` : ''}`);
  };
}
app.get('/discover', browseRedirect(null));
app.get('/rent', browseRedirect('rent'));
app.get('/buy', browseRedirect('sale'));
app.get('/login', (req, res) => {
  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(302, `/auth/login.html${query}`);
});
app.get('/register', (req, res) => {
  const query = req.originalUrl.includes('?') ? req.originalUrl.slice(req.originalUrl.indexOf('?')) : '';
  res.redirect(302, `/auth/register.html${query}`);
});
app.get(['/how-it-works', '/how-it-works.html'], (_req, res) => {
  res.redirect(302, '/#how-it-works');
});

app.use(cors({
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

// Health
app.get('/api/health', (_req, res) => {
  res.json({ ok: true, service: 'nyumbaconnect', time: new Date().toISOString() });
});
app.get('/api/ready', async (_req, res) => {
  try {
    await healthCheck();
    res.json({ ok: true, service: 'nyumbaconnect', database: 'connected', environment: process.env.NODE_ENV || 'development' });
  } catch {
    res.status(503).json({ ok: false, service: 'nyumbaconnect', database: 'unavailable' });
  }
});

// Uploaded files
app.use('/uploads', express.static(path.join(__dirname, '../uploads')));

// Serve the React homepage build before the existing multi-page frontend.
const buildRoot = path.join(__dirname, '../dist');
app.use(express.static(buildRoot));

// Existing account, dashboard, and marketplace pages
const publicRoot = path.join(__dirname, '..');
app.use(express.static(publicRoot, {
  extensions: ['html'],
  index: 'index.html'
}));

// SPA-ish fallback for HTML pages
app.use((req, res, next) => {
  if (req.method === 'GET' && !req.path.startsWith('/api') && !req.path.startsWith('/uploads')) {
    const file = path.join(publicRoot, req.path.endsWith('.html') ? req.path : req.path + '.html');
    return res.sendFile(file, (err) => {
      if (err) next();
    });
  }
  next();
});

// Error handler
app.use((err, _req, res, _next) => {
  console.error(err);
  if (err instanceof multer.MulterError || err.message?.includes('Only JPEG')) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: err.message } });
  }
  if (err.code === '57P01' || err.code === 'ECONNREFUSED' || err.code === 'ENOTFOUND') {
    return res.status(503).json({ error: { code: 'DATABASE_UNAVAILABLE', message: 'Database temporarily unavailable' } });
  }
  res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Internal server error' } });
});

// multer ref for error handler
const multer = require('multer');

let server;
if (require.main === module) {
  server = app.listen(PORT, '0.0.0.0', () => {
    console.log(`NyumbaConnect listening on port ${PORT}`);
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