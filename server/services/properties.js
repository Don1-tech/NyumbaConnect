const { getDb } = require('../db');
const { findCounty } = require('./locations');

function parseAmenities(raw) {
  if (!raw) return [];
  try {
    return typeof raw === 'string' ? JSON.parse(raw) : raw;
  } catch {
    return [];
  }
}

function getImages(propertyId) {
  const db = getDb();
  return db.prepare(
    'SELECT id, url, sort_order as sortOrder, is_cover as isCover FROM property_images WHERE property_id = ? ORDER BY sort_order ASC'
  ).all(propertyId);
}

function hasPublicEntitlement(landlordId, purpose) {
  const category = purpose === 'sale' ? 'sale' : 'rental';
  const db = getDb();
  const graceDays = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'grace_period_days'"
  ).get()?.value || 0);
  return !!db.prepare(`
    SELECT 1
    FROM users owner
    JOIN landlord_entitlements e ON e.user_id = owner.id
    WHERE owner.id = ? AND owner.verified = 1 AND owner.suspended = 0 AND e.category = ?
      AND (
        (e.status = 'trial_active' AND datetime(e.trial_expires_at) > datetime('now')) OR
        (e.status = 'active' AND datetime(e.expires_at) > datetime('now')) OR
        (e.status = 'overdue' AND datetime(e.expires_at, '+' || ? || ' days') > datetime('now'))
      )
    LIMIT 1
  `).get(landlordId, category, graceDays);
}

function expireLandlordListings() {
  const db = getDb();
  const graceDays = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'grace_period_days'"
  ).get()?.value || 0);
  db.prepare(`
    UPDATE landlord_entitlements
    SET status = 'trial_expired', updated_at = datetime('now')
    WHERE status = 'trial_active' AND datetime(trial_expires_at) <= datetime('now')
  `).run();
  db.prepare(`
    UPDATE landlord_entitlements
    SET status = 'expired', updated_at = datetime('now')
    WHERE status = 'active' AND datetime(expires_at) <= datetime('now')
      AND datetime(expires_at, '+' || ? || ' days') <= datetime('now')
  `).run(graceDays);
  db.prepare(`
    UPDATE landlord_entitlements
    SET status = 'overdue', updated_at = datetime('now')
    WHERE status = 'active' AND datetime(expires_at) <= datetime('now')
      AND datetime(expires_at, '+' || ? || ' days') > datetime('now')
  `).run(graceDays);
  db.prepare(`
    UPDATE landlord_entitlements
    SET status = 'expired', updated_at = datetime('now')
    WHERE status = 'overdue'
      AND datetime(expires_at, '+' || ? || ' days') <= datetime('now')
  `).run(graceDays);
  db.prepare(`
    UPDATE properties SET status = 'expired', updated_at = datetime('now')
    WHERE status = 'published'
      AND EXISTS (
        SELECT 1 FROM landlord_entitlements e
        WHERE e.user_id = properties.landlord_id
          AND e.category = CASE WHEN properties.purpose = 'sale' THEN 'sale' ELSE 'rental' END
          AND e.status IN ('trial_expired', 'expired', 'cancelled', 'payment_failed')
      )
  `).run();
}

function mapProperty(row, { includeImages = true, includeLandlord = true } = {}) {
  if (!row) return null;
  const db = getDb();
  const images = includeImages ? getImages(row.id).map(i => i.url) : [];
  const imageRecords = includeImages ? getImages(row.id) : [];
  let landlord = null;
  if (includeLandlord) {
    const u = db.prepare('SELECT id, full_name, business_name, phone, verified, show_phone, photo_url FROM users WHERE id = ?').get(row.landlord_id);
    if (u) {
      landlord = {
        id: u.id,
        fullName: u.full_name,
        businessName: u.business_name,
        verified: !!u.verified,
        photoUrl: u.photo_url,
        phone: u.show_phone ? u.phone : null
      };
    }
  }
  return {
    id: row.id,
    landlordId: row.landlord_id,
    title: row.title,
    description: row.description,
    purpose: row.purpose,
    type: row.type,
    county: row.county,
    countyCode: row.county_code || null,
    subCountyId: row.subcounty_id || null,
    subCounty: (() => {
      const county = findCounty(row.county_code || row.county);
      return county?.subCounties.find(item => item.id === row.subcounty_id)?.name || null;
    })(),
    town: row.town,
    estate: row.estate,
    street: row.street,
    addressNotes: row.address_notes,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    toilets: row.toilets,
    size: row.size,
    sizeUnit: row.size_unit,
    floor: row.floor_number,
    floors: row.floors,
    furnished: !!row.furnished,
    price: row.price,
    deposit: row.deposit,
    serviceCharge: row.service_charge,
    negotiable: !!row.negotiable,
    amenities: parseAmenities(row.amenities),
    status: row.status,
    verified: !!row.verified,
    availabilityDate: row.availability_date,
    views: row.views || 0,
    coverImage: row.cover_image || images[0] || null,
    images,
    imageRecords,
    landlord,
    landlordName: landlord?.fullName || null,
    agencyName: landlord?.businessName || null,
    createdAt: row.created_at,
    updatedAt: row.updated_at
  };
}

function searchProperties(filters = {}) {
  const db = getDb();
  expireLandlordListings();
  const graceDays = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'grace_period_days'"
  ).get()?.value || 0);

  const rentLimit = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'rent_price_limit_kes'"
  ).get()?.value || 150000);
  const saleLimit = Number(db.prepare(
    "SELECT value FROM platform_settings WHERE key = 'sale_price_limit_kes'"
  ).get()?.value || 40000000);
  const where = [
    "properties.status = 'published'",
    'properties.price > 0',
    "( (properties.purpose = 'sale' AND properties.price <= ?) OR (properties.purpose IN ('rent','short') AND properties.price <= ?) )",
    `EXISTS (
      SELECT 1 FROM users owner
      JOIN landlord_entitlements e ON e.user_id = owner.id
      WHERE owner.id = properties.landlord_id AND owner.verified = 1 AND owner.suspended = 0
        AND e.category = CASE WHEN properties.purpose = 'sale' THEN 'sale' ELSE 'rental' END
        AND (
          (e.status = 'trial_active' AND datetime(e.trial_expires_at) > datetime('now')) OR
          (e.status = 'active' AND datetime(e.expires_at) > datetime('now')) OR
          (e.status = 'overdue' AND datetime(e.expires_at, '+' || ? || ' days') > datetime('now'))
        )
    )`
  ];
  const params = [saleLimit, rentLimit, graceDays];

  if (filters.purpose) {
    where.push('purpose = ?');
    params.push(filters.purpose);
  }
  if (filters.type) {
    const types = Array.isArray(filters.type) ? filters.type : String(filters.type).split(',');
    where.push(`type IN (${types.map(() => '?').join(',')})`);
    params.push(...types);
  }
  if (filters.countyCode || filters.county) {
    const county = findCounty(filters.countyCode || filters.county);
    if (county) {
      where.push('county_code = ?');
      params.push(county.code);
    }
  }
  if (filters.subCountyId) {
    where.push('subcounty_id = ?');
    params.push(filters.subCountyId);
  }
  if (filters.town) {
    where.push('(LOWER(town) LIKE ? OR LOWER(estate) LIKE ?)');
    params.push(`%${filters.town.toLowerCase()}%`, `%${filters.town.toLowerCase()}%`);
  }
  if (filters.estate) {
    const estate = `%${String(filters.estate).trim().toLowerCase()}%`;
    where.push("(LOWER(COALESCE(estate, '')) LIKE ? OR LOWER(COALESCE(town, '')) LIKE ?)");
    params.push(estate, estate);
  }
  if (filters.minPrice != null && filters.minPrice !== '') {
    where.push('price >= ?');
    params.push(Number(filters.minPrice));
  }
  if (filters.maxPrice != null && filters.maxPrice !== '') {
    where.push('price <= ?');
    params.push(Number(filters.maxPrice));
  }
  if (filters.bedrooms != null && filters.bedrooms !== '') {
    if (filters.bedrooms === '5+') {
      where.push('bedrooms >= 5');
    } else {
      where.push('bedrooms = ?');
      params.push(Number(filters.bedrooms));
    }
  }
  if (filters.bathrooms != null && filters.bathrooms !== '') {
    where.push('bathrooms >= ?');
    params.push(Number(filters.bathrooms));
  }
  if (filters.furnished === 'true' || filters.furnished === true) {
    where.push('furnished = 1');
  }
  if (filters.verified === 'true' || filters.verified === true) {
    where.push('verified = 1');
  }
  if (filters.q) {
    where.push('(LOWER(title) LIKE ? OR LOWER(description) LIKE ? OR LOWER(estate) LIKE ? OR LOWER(town) LIKE ? OR LOWER(county) LIKE ?)');
    const q = `%${filters.q.toLowerCase()}%`;
    params.push(q, q, q, q, q);
  }
  if (filters.amenities) {
    const list = Array.isArray(filters.amenities) ? filters.amenities : String(filters.amenities).split(',');
    for (const a of list) {
      where.push('amenities LIKE ?');
      params.push(`%${a}%`);
    }
  }

  let order = 'created_at DESC';
  switch (filters.sort) {
    case 'oldest': order = 'created_at ASC'; break;
    case 'price_asc': order = 'price ASC'; break;
    case 'price_desc': order = 'price DESC'; break;
    case 'beds_desc': order = 'bedrooms DESC'; break;
    case 'size_desc': order = 'size DESC'; break;
    case 'views': order = 'views DESC'; break;
    default: order = 'created_at DESC';
  }

  const page = Math.max(1, Number(filters.page) || 1);
  const limit = Math.min(50, Math.max(1, Number(filters.limit) || 24));
  const offset = (page - 1) * limit;

  const whereSql = where.join(' AND ');
  const total = db.prepare(`SELECT COUNT(*) as c FROM properties WHERE ${whereSql}`).get(...params).c;
  const rows = db.prepare(
    `SELECT * FROM properties WHERE ${whereSql} ORDER BY ${order} LIMIT ? OFFSET ?`
  ).all(...params, limit, offset);

  return {
    data: rows.map(r => mapProperty(r)),
    meta: { total, page, limit, pages: Math.ceil(total / limit) }
  };
}

module.exports = {
  mapProperty, searchProperties, getImages, parseAmenities, hasPublicEntitlement, expireLandlordListings
};