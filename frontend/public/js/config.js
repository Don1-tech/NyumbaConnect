/**
 * PropertyConnect frontend configuration
 */
const CONFIG = {
  APP_NAME: 'PropertyConnect',
  APP_TAGLINE: 'Find Your Next Home in Kenya',
  CURRENCY: 'KES',
  CURRENCY_LOCALE: 'en-KE',
  API_BASE: (window.__PROPERTYCONNECT_API_BASE_URL__ || window.location.origin).replace(/\/+$/, '') + '/api',
  TOKEN_KEY: 'nc_access_token',
  REFRESH_TOKEN_KEY: 'nc_refresh_token',
  USER_KEY: 'nc_user_cache',

  SUBSCRIPTIONS: {
    rental: { id: 'rental_monthly', name: 'Rental landlord', price: 3000, currency: 'KES', durationDays: 30 },
    sale: { id: 'sale_monthly', name: 'Property seller', price: 10000, currency: 'KES', durationDays: 30 }
  },

  PROPERTY_TYPES: [
    { id: 'bedsitter', label: 'Bedsitter' },
    { id: 'single_room', label: 'Single Room' },
    { id: 'double_room', label: 'Double Room' },
    { id: 'studio', label: 'Studio' },
    { id: '1bed', label: '1 Bedroom Apartment' },
    { id: '2bed', label: '2 Bedroom Apartment' },
    { id: '3bed', label: '3 Bedroom Apartment' },
    { id: '4bed', label: '4 Bedroom Apartment' },
    { id: '5bed', label: '5+ Bedroom Apartment' },
    { id: 'maisonette', label: 'Maisonette' },
    { id: 'bungalow', label: 'Bungalow' },
    { id: 'townhouse', label: 'Townhouse' },
    { id: 'villa', label: 'Villa' },
    { id: 'standalone', label: 'Standalone House' },
    { id: 'furnished_apt', label: 'Furnished Apartment' },
    { id: 'serviced_apt', label: 'Serviced Apartment' },
    { id: 'commercial', label: 'Commercial Property' },
    { id: 'office', label: 'Office' },
    { id: 'shop', label: 'Shop' },
    { id: 'warehouse', label: 'Warehouse' },
    { id: 'land', label: 'Plot / Land' }
  ],

  AMENITIES: [
    { id: 'parking', label: 'Parking' },
    { id: 'security', label: '24/7 Security' },
    { id: 'water', label: 'Reliable Water' },
    { id: 'electricity', label: 'Backup Electricity' },
    { id: 'internet', label: 'Fibre Internet' },
    { id: 'balcony', label: 'Balcony' },
    { id: 'garden', label: 'Garden' },
    { id: 'pool', label: 'Swimming Pool' },
    { id: 'lift', label: 'Lift / Elevator' },
    { id: 'gym', label: 'Gym' },
    { id: 'cctv', label: 'CCTV' },
    { id: 'borehole', label: 'Borehole' },
    { id: 'generator', label: 'Generator' },
    { id: 'furnished', label: 'Furnished' },
    { id: 'pet_friendly', label: 'Pet Friendly' }
  ]
};
