/**
 * Smoke tests against a running server (npm start)
 * Usage: node scripts/test-api.js
 */
const BASE = process.env.API_BASE || 'http://localhost:3000/api';

async function req(path, opts = {}) {
  const res = await fetch(BASE + path, {
    ...opts,
    headers: {
      'Content-Type': 'application/json',
      ...(opts.token ? { Authorization: 'Bearer ' + opts.token } : {}),
      ...opts.headers
    },
    body: opts.body ? JSON.stringify(opts.body) : undefined
  });
  const data = await res.json().catch(() => ({}));
  return { status: res.status, data };
}

function assert(cond, msg) {
  if (!cond) throw new Error('FAIL: ' + msg);
  console.log('  ✓', msg);
}

(async () => {
  console.log('NyumbaConnect API smoke tests\n');

  let r = await req('/health');
  assert(r.status === 200 && r.data.ok, 'GET /health');

  r = await req('/properties');
  assert(r.status === 200 && Array.isArray(r.data.data), 'GET /properties returns list');
  const propId = r.data.data[0]?.id;
  assert(propId, 'Has at least one property');

  r = await req('/auth/login', { method: 'POST', body: { email: 'amina.hassan@example.com', password: 'Seeker@123' } });
  assert(r.status === 200 && r.data.accessToken, 'Seeker login');
  const seekerToken = r.data.accessToken;

  r = await req('/auth/login', { method: 'POST', body: { email: 'james.mwangi@example.com', password: 'Landlord@123' } });
  assert(r.status === 200 && r.data.accessToken, 'Landlord login');
  const landlordToken = r.data.accessToken;

  r = await req('/properties', {
    method: 'POST',
    token: seekerToken,
    body: { title: 'Hack', purpose: 'rent', type: '1bed', county: 'Nairobi', price: 1000 }
  });
  assert(r.status === 403, 'Seeker cannot create property');

  r = await req('/viewings', {
    method: 'POST',
    token: seekerToken,
    body: {
      propertyId: propId,
      preferredDate: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
      preferredTime: 'Morning (8–12)',
      message: 'Smoke test viewing',
      phone: '+254733445566'
    }
  });
  assert(r.status === 201 && r.data.data?.reference, 'Create viewing request');
  const viewingId = r.data.data.id;

  r = await req('/notifications', { token: landlordToken });
  assert(r.status === 200 && r.data.data.length >= 1, 'Landlord received notification');

  r = await req('/viewings/' + viewingId + '/status', {
    method: 'PATCH',
    token: landlordToken,
    body: { status: 'accepted', landlordMessage: 'See you then' }
  });
  assert(r.status === 200 && r.data.data.status === 'accepted', 'Landlord accepts viewing');

  r = await req('/notifications', { token: seekerToken });
  assert(r.status === 200, 'Seeker can list notifications');

  r = await req('/favourites/' + propId, { method: 'POST', token: seekerToken });
  assert(r.status === 201, 'Add favourite');

  r = await req('/enquiries', {
    method: 'POST',
    token: seekerToken,
    body: { propertyId: propId, message: 'Is parking included?', phone: '+254733445566' }
  });
  assert(r.status === 201, 'Create enquiry');

  r = await req('/dashboard/landlord', { token: landlordToken });
  assert(r.status === 200 && r.data.stats, 'Landlord dashboard stats');

  r = await req('/dashboard/seeker', { token: seekerToken });
  assert(r.status === 200 && r.data.stats, 'Seeker dashboard stats');

  console.log('\nAll smoke tests passed.');
})().catch(err => {
  console.error(err.message || err);
  process.exit(1);
});
