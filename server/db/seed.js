/**
 * Seed local demo users and sample properties.
 */
require('dotenv').config();
if (process.env.NODE_ENV !== 'development' || process.env.ALLOW_DEMO_SEED !== 'true') {
  throw new Error('Demo data seeding is disabled. Set NODE_ENV=development and ALLOW_DEMO_SEED=true explicitly.');
}
const bcrypt = require('bcryptjs');
const { v4: uuid } = require('uuid');
const { getDb } = require('./index');
const { findCounty } = require('../services/locations');

// Ensure schema exists
require('./migrate');

const db = getDb();

function seed() {
  const userCount = db.prepare('SELECT COUNT(*) as c FROM users').get().c;
  if (userCount > 0) {
    console.log('Database already has users — skipping seed.');
    return;
  }

  const hash = (pw) => bcrypt.hashSync(pw, 10);
  const now = new Date().toISOString();
  const expires = new Date(Date.now() + 25 * 24 * 60 * 60 * 1000).toISOString();

  const landlordId = uuid();
  const agentId = uuid();
  const seekerId = uuid();

  const insertUser = db.prepare(`
    INSERT INTO users (id, full_name, email, phone, password_hash, role, account_type, business_name, location, verified, email_verified, created_at, updated_at)
    VALUES (@id, @full_name, @email, @phone, @password_hash, @role, @account_type, @business_name, @location, @verified, @email_verified, @created_at, @updated_at)
  `);

  insertUser.run({
    id: landlordId,
    full_name: 'James Mwangi',
    email: 'james.mwangi@example.com',
    phone: '+254712345678',
    password_hash: hash('Landlord@123'),
    role: 'landlord',
    account_type: 'individual',
    business_name: null,
    location: 'Nairobi',
    verified: 1,
    email_verified: 1,
    created_at: now,
    updated_at: now
  });

  insertUser.run({
    id: agentId,
    full_name: 'Grace Wanjiku',
    email: 'grace@primehomes.co.ke',
    phone: '+254722334455',
    password_hash: hash('Landlord@123'),
    role: 'landlord',
    account_type: 'agent',
    business_name: 'Prime Homes Agency',
    location: 'Westlands, Nairobi',
    verified: 1,
    email_verified: 1,
    created_at: now,
    updated_at: now
  });

  insertUser.run({
    id: seekerId,
    full_name: 'Amina Hassan',
    email: 'amina.hassan@example.com',
    phone: '+254733445566',
    password_hash: hash('Seeker@123'),
    role: 'seeker',
    account_type: null,
    business_name: null,
    location: 'Nairobi',
    verified: 0,
    email_verified: 1,
    created_at: now,
    updated_at: now
  });

  const insertSub = db.prepare(`
    INSERT INTO subscriptions (id, user_id, plan_id, status, amount_kes, started_at, expires_at, payment_ref, created_at, updated_at)
    VALUES (@id, @user_id, @plan_id, 'active', @amount_kes, @started_at, @expires_at, @payment_ref, @created_at, @updated_at)
  `);

  insertSub.run({
    id: uuid(), user_id: landlordId, plan_id: 'rental_monthly', amount_kes: 3000,
    started_at: now, expires_at: expires, payment_ref: 'SEED-MPESA-001', created_at: now, updated_at: now
  });
  insertSub.run({
    id: uuid(), user_id: agentId, plan_id: 'rental_monthly', amount_kes: 3000,
    started_at: now, expires_at: expires, payment_ref: 'SEED-MPESA-002', created_at: now, updated_at: now
  });
  insertSub.run({
    id: uuid(), user_id: agentId, plan_id: 'sale_monthly', amount_kes: 10000,
    started_at: now, expires_at: expires, payment_ref: 'SEED-MPESA-003', created_at: now, updated_at: now
  });

  const insertEntitlement = db.prepare(`
    INSERT INTO landlord_entitlements
      (id, user_id, category, status, started_at, expires_at, renewal_at, created_at, updated_at)
    VALUES (?, ?, ?, 'active', ?, ?, ?, ?, ?)
  `);
  for (const [userId, category] of [[landlordId, 'rental'], [agentId, 'rental'], [agentId, 'sale']]) {
    insertEntitlement.run(uuid(), userId, category, now, expires, expires, now, now);
  }

  const images = [
    'https://images.unsplash.com/photo-1560448204-e02f11c3d0e2?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1502672260266-1c1ef2d93688?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1522708323590-d24dbb6b0267?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1493809842364-78817add7ffb?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1560185127-6ed189bf61f2?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1512917774080-9991f1c4c750?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600596542815-ffad4c1539a9?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600585154340-be6161a56a0c?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600607687939-ce8a6c25118c?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600566753190-17f0baa2a6c3?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600047509807-ba8f99d2cdde?w=800&h=600&fit=crop',
    'https://images.unsplash.com/photo-1600210492486-724fe5c67fb0?w=800&h=600&fit=crop'
  ];

  const samples = [
    {
      landlord_id: landlordId, title: 'Modern 2-Bedroom Apartment in Kilimani', purpose: 'rent', type: '2bed',
      county: 'Nairobi', town: 'Nairobi', estate: 'Kilimani', street: 'Argwings Kodhek Road',
      bedrooms: 2, bathrooms: 2, toilets: 2, size: 950, furnished: 1, price: 55000, deposit: 110000, service_charge: 3000,
      description: 'Spacious and well-maintained 2-bedroom apartment in the heart of Kilimani. Features an open-plan living area, modern kitchen with fitted cabinets, master en-suite, and a sunny balcony. Walking distance to Yaya Centre. 24/7 security with CCTV.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'internet', 'balcony', 'cctv', 'lift']),
      status: 'published', verified: 1, views: 342, cover_image: images[0], imgs: [images[0], images[1], images[2]]
    },
    {
      landlord_id: landlordId, title: 'Affordable Bedsitter in Pipeline, Embakasi', purpose: 'rent', type: 'bedsitter',
      county: 'Nairobi', town: 'Nairobi', estate: 'Pipeline', street: 'Outer Ring Road',
      bedrooms: 0, bathrooms: 1, toilets: 1, size: 220, furnished: 0, price: 8500, deposit: 17000, service_charge: 500,
      description: 'Clean bedsitter ideal for students or young professionals. Shared compound with reliable water and electricity. Close to matatu stages.',
      amenities: JSON.stringify(['water', 'security', 'parking']),
      status: 'published', verified: 0, views: 189, cover_image: images[3], imgs: [images[3], images[4]]
    },
    {
      landlord_id: agentId, title: 'Luxury 4-Bedroom Villa in Karen', purpose: 'sale', type: 'villa',
      county: 'Nairobi', town: 'Nairobi', estate: 'Karen', street: 'Karen Road',
      bedrooms: 4, bathrooms: 4, toilets: 5, size: 4200, furnished: 0, price: 40000000, deposit: null, service_charge: null,
      description: 'Stunning modern villa on a half-acre plot in prestigious Karen. Double-volume living room, gourmet kitchen, staff quarters, landscaped garden with pool. Gated community.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'electricity', 'garden', 'pool', 'cctv', 'generator', 'borehole']),
      status: 'published', verified: 1, views: 567, cover_image: images[5], imgs: [images[5], images[6], images[7], images[8]]
    },
    {
      landlord_id: agentId, title: 'Spacious 3-Bedroom Maisonette in Syokimau', purpose: 'rent', type: 'maisonette',
      county: 'Machakos', town: 'Syokimau', estate: 'Syokimau', street: 'Mombasa Road',
      bedrooms: 3, bathrooms: 3, toilets: 3, size: 1800, furnished: 0, price: 45000, deposit: 90000, service_charge: 2000,
      description: 'Beautiful maisonette in a gated community off Mombasa Road. Master with walk-in closet, modern kitchen, private parking for 2 cars. Borehole and generator. 10 minutes to JKIA.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'electricity', 'garden', 'generator', 'borehole', 'cctv']),
      status: 'published', verified: 1, views: 278, cover_image: images[8], imgs: [images[8], images[9], images[0]]
    },
    {
      landlord_id: landlordId, title: 'Studio Apartment in Westlands', purpose: 'rent', type: 'studio',
      county: 'Nairobi', town: 'Nairobi', estate: 'Westlands', street: 'Ring Road',
      bedrooms: 0, bathrooms: 1, toilets: 1, size: 350, furnished: 1, price: 35000, deposit: 70000, service_charge: 2500,
      description: 'Fully furnished studio in a modern high-rise with rooftop terrace. Gym and secure parking. Walking distance to Westgate and Sarit Centre.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'internet', 'lift', 'gym', 'furnished', 'cctv']),
      status: 'published', verified: 1, views: 412, cover_image: images[1], imgs: [images[1], images[2], images[10]]
    },
    {
      landlord_id: landlordId, title: '1-Bedroom Apartment in Ruaka', purpose: 'rent', type: '1bed',
      county: 'Kiambu', town: 'Ruaka', estate: 'Ruaka', street: 'Limuru Road',
      bedrooms: 1, bathrooms: 1, toilets: 1, size: 480, furnished: 0, price: 22000, deposit: 44000, service_charge: 1500,
      description: 'Bright 1-bedroom near Two Rivers Mall. Tiled floors, fitted kitchen. Secure compound with parking.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'balcony']),
      status: 'published', verified: 0, views: 156, cover_image: images[4], imgs: [images[4], images[3]]
    },
    {
      landlord_id: agentId, title: 'Commercial Shop Space in CBD', purpose: 'rent', type: 'shop',
      county: 'Nairobi', town: 'Nairobi', estate: 'CBD', street: 'Moi Avenue',
      bedrooms: null, bathrooms: 1, toilets: 1, size: 600, furnished: 0, price: 120000, deposit: 360000, service_charge: 8000,
      description: 'Prime ground-floor shop on Moi Avenue with high foot traffic. Suitable for retail or services. Long-term lease preferred.',
      amenities: JSON.stringify(['security', 'water', 'electricity', 'cctv']),
      status: 'published', verified: 1, views: 98, cover_image: images[11], imgs: [images[11], images[10]]
    },
    {
      landlord_id: agentId, title: 'Quarter-Acre Plot in Kitengela', purpose: 'sale', type: 'land',
      county: 'Kajiado', town: 'Kitengela', estate: 'Kitengela', street: 'Namanga Road',
      bedrooms: null, bathrooms: null, toilets: null, size: 0.25, size_unit: 'acres', furnished: 0, price: 3500000, deposit: null, service_charge: null,
      description: 'Ready title deed quarter-acre plot. Flat terrain, all-weather road access. Water and electricity nearby.',
      amenities: JSON.stringify([]),
      status: 'published', verified: 1, views: 234, cover_image: images[6], imgs: [images[6], images[7]]
    },
    {
      landlord_id: agentId, title: 'Serviced 2-Bedroom Apartment in Lavington', purpose: 'rent', type: 'serviced_apt',
      county: 'Nairobi', town: 'Nairobi', estate: 'Lavington', street: 'James Gichuru Road',
      bedrooms: 2, bathrooms: 2, toilets: 2, size: 1100, furnished: 1, price: 95000, deposit: 190000, service_charge: 0,
      description: 'Fully serviced luxury apartment with housekeeping, WiFi, DSTV. Concierge, gym, backup power. Flexible lease.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'electricity', 'internet', 'balcony', 'lift', 'gym', 'furnished', 'generator', 'cctv']),
      status: 'published', verified: 1, views: 445, cover_image: images[2], imgs: [images[2], images[0], images[5]]
    },
    {
      landlord_id: landlordId, title: '3-Bedroom Bungalow in Nakuru Town', purpose: 'rent', type: 'bungalow',
      county: 'Nakuru', town: 'Nakuru', estate: 'Section 58', street: 'Kanu Street',
      bedrooms: 3, bathrooms: 2, toilets: 2, size: 1600, furnished: 0, price: 28000, deposit: 56000, service_charge: 0,
      description: 'Stand-alone bungalow with private compound. Spacious rooms, mature garden, borehole water.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'garden', 'borehole']),
      status: 'published', verified: 0, views: 87, cover_image: images[9], imgs: [images[9], images[8]]
    },
    {
      landlord_id: landlordId, title: 'Double Room in South B', purpose: 'rent', type: 'double_room',
      county: 'Nairobi', town: 'Nairobi', estate: 'South B', street: 'Muhuri Road',
      bedrooms: 1, bathrooms: 1, toilets: 1, size: 280, furnished: 0, price: 12000, deposit: 24000, service_charge: 800,
      description: 'Self-contained double room with private bathroom and kitchenette. Quiet compound.',
      amenities: JSON.stringify(['water', 'security', 'parking']),
      status: 'published', verified: 0, views: 203, cover_image: images[3], imgs: [images[3]]
    },
    {
      landlord_id: agentId, title: 'Office Space in Upper Hill', purpose: 'rent', type: 'office',
      county: 'Nairobi', town: 'Nairobi', estate: 'Upper Hill', street: 'Ragati Road',
      bedrooms: null, bathrooms: 2, toilets: 2, size: 1500, furnished: 0, price: 150000, deposit: 450000, service_charge: 15000,
      description: 'Open-plan office in Grade A building with city views. Boardroom, reception, pantry. High-speed lifts and backup power.',
      amenities: JSON.stringify(['parking', 'security', 'water', 'electricity', 'internet', 'lift', 'generator', 'cctv']),
      status: 'published', verified: 1, views: 76, cover_image: images[10], imgs: [images[10], images[11]]
    }
  ];

  const insertProp = db.prepare(`
    INSERT INTO properties (
      id, landlord_id, title, description, purpose, type, county, county_code, town, estate, street,
      bedrooms, bathrooms, toilets, size, size_unit, furnished, price, deposit, service_charge,
      amenities, status, verified, views, cover_image, created_at, updated_at
    ) VALUES (
      @id, @landlord_id, @title, @description, @purpose, @type, @county, @county_code, @town, @estate, @street,
      @bedrooms, @bathrooms, @toilets, @size, @size_unit, @furnished, @price, @deposit, @service_charge,
      @amenities, @status, @verified, @views, @cover_image, @created_at, @updated_at
    )
  `);

  const insertImg = db.prepare(`
    INSERT INTO property_images (id, property_id, url, sort_order, is_cover, created_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `);

  for (const s of samples) {
    const id = uuid();
    insertProp.run({
      id,
      landlord_id: s.landlord_id,
      title: s.title,
      description: s.description,
      purpose: s.purpose,
      type: s.type,
      county: s.county,
      county_code: findCounty(s.county)?.code || null,
      town: s.town,
      estate: s.estate,
      street: s.street,
      bedrooms: s.bedrooms,
      bathrooms: s.bathrooms,
      toilets: s.toilets,
      size: s.size,
      size_unit: s.size_unit || 'sqft',
      furnished: s.furnished,
      price: s.price,
      deposit: s.deposit,
      service_charge: s.service_charge,
      amenities: s.amenities,
      status: s.status,
      verified: s.verified,
      views: s.views,
      cover_image: s.cover_image,
      created_at: now,
      updated_at: now
    });
    (s.imgs || []).forEach((url, i) => {
      insertImg.run(uuid(), id, url, i, i === 0 ? 1 : 0, now);
    });
  }

  console.log('Seed complete: 3 demo users, 3 sample entitlements, 12 sample properties');
}

seed();