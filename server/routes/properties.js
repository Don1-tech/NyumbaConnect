const express = require('express');
const path = require('path');
const fs = require('fs');
const multer = require('multer');
const { v4: uuid } = require('uuid');
const { getDb } = require('../db');
const { authRequired, optionalAuth, requireRole, hasPropertyEntitlement } = require('../middleware/auth');
const { mapProperty, searchProperties, expireLandlordListings } = require('../services/properties');
const { resolveLocation } = require('../services/locations');

const router = express.Router();

function priceLimit(db, purpose) {
  const key = purpose === 'sale' ? 'sale_price_limit_kes' : 'rent_price_limit_kes';
  const fallback = purpose === 'sale' ? 40000000 : 150000;
  return Number(db.prepare('SELECT value FROM platform_settings WHERE key = ?').get(key)?.value || fallback);
}

function hasListingCapacity(db, landlordId, purpose, excludeId) {
  const category = purpose === 'sale' ? 'sale' : 'rental';
  const plan = db.prepare('SELECT listing_limit FROM subscription_plans WHERE category = ?').get(category);
  if (!plan || plan.listing_limit == null) return true;
  const count = db.prepare(`
    SELECT COUNT(*) AS count FROM properties
    WHERE landlord_id = ? AND purpose = ? AND status = 'published'
      AND (? IS NULL OR id != ?)
  `).get(landlordId, purpose, excludeId || null, excludeId || null).count;
  return count < plan.listing_limit;
}

const uploadDir = path.join(__dirname, '../../uploads/properties');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `${uuid()}${ext}`);
  }
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024, files: 12 },
  fileFilter: (_req, file, cb) => {
    const ok = ['image/jpeg', 'image/png', 'image/webp', 'image/gif'].includes(file.mimetype);
    cb(ok ? null : new Error('Only JPEG, PNG, WebP, GIF images allowed'), ok);
  }
});

// Public list
router.get('/', optionalAuth, (req, res) => {
  try {
    if (req.query.countyCode || req.query.county || req.query.subCountyId) {
      const location = resolveLocation(req.query.countyCode || req.query.county, req.query.subCountyId);
      if (location.error) {
        return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: location.error } });
      }
    }
    const result = searchProperties(req.query);
    if (!req.user?.email_verified && req.user?.role !== 'admin') {
      result.data = result.data.map(property => ({
        id: property.id,
        title: property.title,
        purpose: property.purpose,
        type: property.type,
        county: property.county,
        countyCode: property.countyCode,
        town: property.town,
        estate: property.estate,
        bedrooms: property.bedrooms,
        bathrooms: property.bathrooms,
        size: property.size,
        sizeUnit: property.sizeUnit,
        price: property.price,
        status: property.status,
        verified: property.verified,
        coverImage: property.coverImage,
        images: property.coverImage ? [property.coverImage] : []
      }));
    }
    res.json(result);
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Search failed' } });
  }
});

// Landlord's own properties
router.get('/mine', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  expireLandlordListings();
  const landlordId = req.user.role === 'admin' && req.query.landlordId ? req.query.landlordId : req.user.id;
  const rows = db.prepare('SELECT * FROM properties WHERE landlord_id = ? ORDER BY created_at DESC').all(landlordId);
  res.json({ data: rows.map(r => mapProperty(r)) });
});

router.get('/:id', optionalAuth, (req, res) => {
  const db = getDb();
  expireLandlordListings();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) {
    return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  }
  if (!req.user || (!req.user.email_verified && req.user.role !== 'admin')) {
    return res.status(req.user ? 403 : 401).json({
      error: {
        code: req.user ? 'EMAIL_VERIFICATION_REQUIRED' : 'AUTHENTICATION_REQUIRED',
        message: req.user ? 'Verify your email address to view full property details' : 'Create an account or sign in to view full property details'
      }
    });
  }
  // Increment views for published listings
  if (row.status === 'published') {
    const { hasPublicEntitlement } = require('../services/properties');
    if (!hasPublicEntitlement(row.landlord_id, row.purpose)) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    }
    db.prepare('UPDATE properties SET views = views + 1 WHERE id = ?').run(row.id);
    row.views = (row.views || 0) + 1;
  }
  // Non-owners only see published
  if (row.status !== 'published') {
    if (!req.user || (req.user.id !== row.landlord_id && req.user.role !== 'admin')) {
      return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    }
  }
  res.json({ data: mapProperty(row) });
});

router.post('/', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  try {
    const b = req.body || {};
    if (!b.title || !b.purpose || !b.type || !(b.countyCode || b.county) || b.price == null) {
      return res.status(400).json({
        error: { code: 'VALIDATION_ERROR', message: 'title, purpose, type, county and price are required' }
      });
    }
    if (!['rent', 'sale'].includes(b.purpose)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid purpose' } });
    }

    const location = resolveLocation(b.countyCode || b.county, b.subCountyId);
    if (location.error) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: location.error } });
    }
    if (!location.subCounty) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Select a sub-county' } });
    }
    const db = getDb();
    const price = Number(b.price);
    const maximumPrice = priceLimit(db, b.purpose);
    if (!Number.isSafeInteger(price) || price <= 0 || price > maximumPrice) {
      return res.status(400).json({
        error: {
          code: 'PRICE_LIMIT_EXCEEDED',
          message: `Price must be a positive whole KES amount no greater than KES ${maximumPrice.toLocaleString('en-KE')}`
        }
      });
    }
    const status = b.status || 'draft';
    if (!['draft', 'pending', 'published'].includes(status)) {
      return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid initial listing status' } });
    }
    if (status === 'published' && req.user.role !== 'admin') {
      if (!req.user.verified) {
        return res.status(403).json({ error: { code: 'LANDLORD_VERIFICATION_REQUIRED', message: 'Landlord verification is required before publishing' } });
      }
      if (!hasPropertyEntitlement(req.user.id, b.purpose)) {
        return res.status(402).json({ error: { code: 'SUBSCRIPTION_REQUIRED', message: 'An active trial or subscription for this property category is required' } });
      }
      if (!hasListingCapacity(db, req.user.id, b.purpose)) {
        return res.status(409).json({ error: { code: 'LISTING_LIMIT_REACHED', message: 'The configured listing limit for this plan has been reached' } });
      }
    }
    const id = uuid();
    const now = new Date().toISOString();
    const amenities = JSON.stringify(Array.isArray(b.amenities) ? b.amenities : []);

    db.prepare(`
      INSERT INTO properties (
        id, landlord_id, title, description, purpose, type, county, county_code, subcounty_id, town, estate, street, address_notes,
        bedrooms, bathrooms, toilets, size, size_unit, floor_number, floors, furnished,
        price, deposit, service_charge, negotiable, amenities, status, availability_date, cover_image,
        created_at, updated_at
      ) VALUES (
        ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?, ?, ?, ?, ?, ?, ?,
        ?, ?
      )
    `).run(
      id, req.user.id, b.title.trim(), b.description || null, b.purpose, b.type,
      location.county.name, location.county.code, location.subCounty?.id || null,
      b.town || null, b.estate || null, b.street || null, b.addressNotes || null,
      b.bedrooms != null ? Number(b.bedrooms) : null,
      b.bathrooms != null ? Number(b.bathrooms) : null,
      b.toilets != null ? Number(b.toilets) : null,
      b.size != null ? Number(b.size) : null,
      b.sizeUnit || 'sqft',
      b.floor != null ? Number(b.floor) : null,
      b.floors != null ? Number(b.floors) : null,
      b.furnished ? 1 : 0,
      price,
      b.deposit != null ? Number(b.deposit) : null,
      b.serviceCharge != null ? Number(b.serviceCharge) : null,
      b.negotiable ? 1 : 0,
      amenities,
      status,
      b.availabilityDate || null,
      b.coverImage || (Array.isArray(b.images) && b.images[0]) || null,
      now, now
    );

    // External image URLs (demo / remote)
    if (Array.isArray(b.images)) {
      const insertImg = db.prepare(
        'INSERT INTO property_images (id, property_id, url, sort_order, is_cover, created_at) VALUES (?, ?, ?, ?, ?, ?)'
      );
      b.images.forEach((url, i) => {
        if (url) insertImg.run(uuid(), id, url, i, i === 0 ? 1 : 0, now);
      });
    }

    const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(id);
    res.status(201).json({ data: mapProperty(row) });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: 'Failed to create property' } });
  }
});

router.patch('/:id', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
  }

  const b = req.body || {};
  const resolvedLocation = resolveLocation(
    b.countyCode || b.county || row.county_code || row.county,
    b.subCountyId !== undefined ? b.subCountyId : row.subcounty_id
  );
  if (resolvedLocation.error) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: resolvedLocation.error } });
  }
  if ((b.countyCode !== undefined || b.county !== undefined || b.subCountyId !== undefined) &&
      !resolvedLocation.subCounty) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Select a sub-county' } });
  }
  const fields = {
    title: b.title !== undefined ? b.title : row.title,
    description: b.description !== undefined ? b.description : row.description,
    purpose: b.purpose || row.purpose,
    type: b.type || row.type,
    county: resolvedLocation.county.name,
    county_code: resolvedLocation.county.code,
    subcounty_id: resolvedLocation.subCounty?.id || null,
    town: b.town !== undefined ? b.town : row.town,
    estate: b.estate !== undefined ? b.estate : row.estate,
    street: b.street !== undefined ? b.street : row.street,
    address_notes: b.addressNotes !== undefined ? b.addressNotes : row.address_notes,
    bedrooms: b.bedrooms !== undefined ? b.bedrooms : row.bedrooms,
    bathrooms: b.bathrooms !== undefined ? b.bathrooms : row.bathrooms,
    toilets: b.toilets !== undefined ? b.toilets : row.toilets,
    size: b.size !== undefined ? b.size : row.size,
    size_unit: b.sizeUnit || row.size_unit,
    furnished: b.furnished !== undefined ? (b.furnished ? 1 : 0) : row.furnished,
    price: b.price !== undefined ? Number(b.price) : row.price,
    deposit: b.deposit !== undefined ? b.deposit : row.deposit,
    service_charge: b.serviceCharge !== undefined ? b.serviceCharge : row.service_charge,
    amenities: b.amenities !== undefined ? JSON.stringify(b.amenities) : row.amenities,
    status: b.status || row.status,
    availability_date: b.availabilityDate !== undefined ? b.availabilityDate : row.availability_date,
    cover_image: b.coverImage !== undefined ? b.coverImage : row.cover_image
  };

  if (!['rent', 'sale'].includes(fields.purpose)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Purpose must be rent or sale' } });
  }
  if (!Number.isSafeInteger(fields.price) || fields.price <= 0 || fields.price > priceLimit(db, fields.purpose)) {
    return res.status(400).json({ error: { code: 'PRICE_LIMIT_EXCEEDED', message: 'Price must be positive and within the configured KES limit' } });
  }
  if (req.user.role !== 'admin' && !['draft', 'pending', 'published', 'unavailable', 'occupied', 'sold'].includes(fields.status)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Invalid listing status' } });
  }
  if (fields.status === 'published' && req.user.role !== 'admin') {
    if (!req.user.verified) {
      return res.status(403).json({ error: { code: 'LANDLORD_VERIFICATION_REQUIRED', message: 'Landlord verification is required before publishing' } });
    }
    if (!hasPropertyEntitlement(req.user.id, fields.purpose)) {
      return res.status(402).json({ error: { code: 'SUBSCRIPTION_REQUIRED', message: 'An active trial or subscription for this property category is required' } });
    }
    if (!hasListingCapacity(db, req.user.id, fields.purpose, row.id)) {
      return res.status(409).json({ error: { code: 'LISTING_LIMIT_REACHED', message: 'The configured listing limit for this plan has been reached' } });
    }
  }

  db.prepare(`
    UPDATE properties SET
      title=?, description=?, purpose=?, type=?, county=?, county_code=?, subcounty_id=?, town=?, estate=?, street=?, address_notes=?,
      bedrooms=?, bathrooms=?, toilets=?, size=?, size_unit=?, furnished=?,
      price=?, deposit=?, service_charge=?, amenities=?, status=?, availability_date=?, cover_image=?,
      updated_at=datetime('now')
    WHERE id=?
  `).run(
    fields.title, fields.description, fields.purpose, fields.type, fields.county, fields.county_code,
    fields.subcounty_id, fields.town,
    fields.estate, fields.street, fields.address_notes, fields.bedrooms, fields.bathrooms,
    fields.toilets, fields.size, fields.size_unit, fields.furnished, fields.price, fields.deposit,
    fields.service_charge, fields.amenities, fields.status, fields.availability_date, fields.cover_image,
    req.params.id
  );

  const updated = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  res.json({ data: mapProperty(updated) });
});

router.delete('/:id', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
  }
  db.prepare('DELETE FROM properties WHERE id = ?').run(req.params.id);
  res.json({ ok: true });
});

router.post('/:id/publish', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
  }
  if (req.user.role !== 'admin' && !req.user.verified) {
    return res.status(403).json({ error: { code: 'LANDLORD_VERIFICATION_REQUIRED', message: 'Landlord verification is required before publishing' } });
  }
  if (!['rent', 'sale'].includes(row.purpose)) {
    return res.status(400).json({ error: { code: 'VALIDATION_ERROR', message: 'Only rental and sale listings can be published' } });
  }
  if (req.user.role !== 'admin' && !hasPropertyEntitlement(req.user.id, row.purpose)) {
    return res.status(402).json({ error: { code: 'SUBSCRIPTION_REQUIRED', message: 'An active trial or subscription for this property category is required' } });
  }
  if (req.user.role !== 'admin' && !hasListingCapacity(db, req.user.id, row.purpose, row.id)) {
    return res.status(409).json({ error: { code: 'LISTING_LIMIT_REACHED', message: 'The configured listing limit for this plan has been reached' } });
  }
  if (Number(row.price) > priceLimit(db, row.purpose)) {
    return res.status(400).json({ error: { code: 'PRICE_LIMIT_EXCEEDED', message: 'Listing price exceeds the configured KES limit' } });
  }
  db.prepare(`UPDATE properties SET status='published', updated_at=datetime('now') WHERE id=?`).run(req.params.id);
  res.json({ data: mapProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id)) });
});

router.post('/:id/unpublish', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
  }
  db.prepare(`UPDATE properties SET status='draft', updated_at=datetime('now') WHERE id=?`).run(req.params.id);
  res.json({ data: mapProperty(db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id)) });
});

// Image upload
router.post('/:id/images', authRequired, requireRole('landlord', 'admin'), upload.array('images', 12), (req, res) => {
  try {
    const db = getDb();
    const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
    if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
    if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
      return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
    }
    const existing = db.prepare('SELECT COUNT(*) as c FROM property_images WHERE property_id = ?').get(req.params.id).c;
    const insertImg = db.prepare(
      'INSERT INTO property_images (id, property_id, url, sort_order, is_cover, created_at) VALUES (?, ?, ?, ?, ?, datetime(\'now\'))'
    );
    const baseUrl = process.env.PUBLIC_URL || '';
    const uploaded = [];
    (req.files || []).forEach((file, i) => {
      const url = `${baseUrl}/uploads/properties/${file.filename}`;
      const id = uuid();
      const isCover = existing === 0 && i === 0 ? 1 : 0;
      insertImg.run(id, req.params.id, url, existing + i, isCover);
      uploaded.push({ id, url, isCover: !!isCover });
      if (isCover) {
        db.prepare('UPDATE properties SET cover_image = ? WHERE id = ?').run(url, req.params.id);
      }
    });
    res.status(201).json({ data: uploaded });
  } catch (err) {
    console.error(err);
    res.status(500).json({ error: { code: 'SERVER_ERROR', message: err.message || 'Upload failed' } });
  }
});

router.delete('/:id/images/:imageId', authRequired, requireRole('landlord', 'admin'), (req, res) => {
  const db = getDb();
  const row = db.prepare('SELECT * FROM properties WHERE id = ?').get(req.params.id);
  if (!row) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Property not found' } });
  if (req.user.role !== 'admin' && row.landlord_id !== req.user.id) {
    return res.status(403).json({ error: { code: 'FORBIDDEN', message: 'Not your property' } });
  }
  const img = db.prepare('SELECT * FROM property_images WHERE id = ? AND property_id = ?').get(req.params.imageId, req.params.id);
  if (!img) return res.status(404).json({ error: { code: 'NOT_FOUND', message: 'Image not found' } });
  db.prepare('DELETE FROM property_images WHERE id = ?').run(img.id);
  // Try delete local file
  if (img.url && img.url.includes('/uploads/properties/')) {
    const filename = path.basename(img.url);
    const fp = path.join(uploadDir, filename);
    if (fs.existsSync(fp)) fs.unlinkSync(fp);
  }
  res.json({ ok: true });
});

module.exports = router;