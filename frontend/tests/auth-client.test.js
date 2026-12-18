const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');

function storage() {
  const values = new Map();
  return {
    getItem: key => values.has(key) ? values.get(key) : null,
    setItem: (key, value) => values.set(key, String(value)),
    removeItem: key => values.delete(key)
  };
}

function loadApi(fetch, apiBaseUrl = '') {
  const localStorage = storage();
  const sessionStorage = storage();
  const cache = { user: null };
  const redirects = [];
  const window = {
    location: { origin: 'http://localhost:5173', pathname: '/user/dashboard.html', search: '' },
    __PROPERTYCONNECT_API_BASE_URL__: apiBaseUrl,
    Auth: { setCachedUser: user => { cache.user = user; } }
  };
  const context = vm.createContext({
    window,
    localStorage,
    sessionStorage,
    fetch,
    FormData,
    location: { pathname: window.location.pathname, search: '', assign: url => redirects.push(url) }
  });
  vm.runInContext(fs.readFileSync(path.join(root, 'js/config.js'), 'utf8'), context);
  vm.runInContext(fs.readFileSync(path.join(root, 'js/api.js'), 'utf8'), context);
  return {
    api: vm.runInContext('API', context),
    localStorage,
    sessionStorage,
    cache,
    redirects
  };
}

function response(status, body) {
  return {
    status,
    ok: status >= 200 && status < 300,
    headers: { get: name => name === 'content-type' ? 'application/json; charset=utf-8' : null },
    text: async () => JSON.stringify(body)
  };
}

test('API client rotates and persists refresh tokens after an expired access token', async () => {
  const requests = [];
  const client = loadApi(async (url, options) => {
    requests.push({ url, options });
    if (url.endsWith('/protected') && requests.length === 1) return response(401, { error: { code: 'UNAUTHORIZED', message: 'Expired' } });
    if (url.endsWith('/auth/refresh')) return response(200, {
      user: { id: 'user-1', role: 'seeker' },
      accessToken: 'fresh-access-token',
      refreshToken: 'rotated-refresh-token'
    });
    return response(200, { ok: true });
  });
  client.api.setToken('old-access-token', true);
  client.api.setRefreshToken('old-refresh-token', true);

  const result = await client.api.get('/protected');

  assert.equal(result.ok, true);
  assert.equal(requests.length, 3);
  assert.equal(requests[1].url, 'http://localhost:5173/api/auth/refresh');
  assert.equal(JSON.parse(requests[1].options.body).refreshToken, 'old-refresh-token');
  assert.equal(requests[2].options.headers.Authorization, 'Bearer fresh-access-token');
  assert.equal(client.localStorage.getItem('nc_access_token'), 'fresh-access-token');
  assert.equal(client.localStorage.getItem('nc_refresh_token'), 'rotated-refresh-token');
  assert.equal(client.cache.user.id, 'user-1');
});

test('API client clears unusable session tokens after refresh is rejected', async () => {
  const client = loadApi(async () => response(401, { error: { code: 'UNAUTHORIZED', message: 'Invalid' } }));
  client.api.setToken('expired-access-token', false);
  client.api.setRefreshToken('expired-refresh-token', false);
  client.sessionStorage.setItem('nc_user_cache', JSON.stringify({ role: 'seeker' }));

  await assert.rejects(client.api.get('/protected'), /Expired|Invalid/);

  assert.equal(client.sessionStorage.getItem('nc_access_token'), null);
  assert.equal(client.sessionStorage.getItem('nc_refresh_token'), null);
  assert.equal(client.sessionStorage.getItem('nc_user_cache'), null);
  assert.equal(client.redirects.length, 1);
  assert.match(client.redirects[0], /^\/auth\/login\.html\?redirect=/);
});

test('API client keeps non-remembered sessions in session storage only', () => {
  const client = loadApi(async () => response(200, { ok: true }));
  client.api.setToken('session-access-token', false);
  client.api.setRefreshToken('session-refresh-token', false);

  assert.equal(client.localStorage.getItem('nc_access_token'), null);
  assert.equal(client.localStorage.getItem('nc_refresh_token'), null);
  assert.equal(client.sessionStorage.getItem('nc_access_token'), 'session-access-token');
  assert.equal(client.sessionStorage.getItem('nc_refresh_token'), 'session-refresh-token');
});

test('API client targets the configured backend and resolves backend uploads', async () => {
  const requests = [];
  const client = loadApi(async (url, options) => {
    requests.push({ url, options });
    return response(200, { data: [] });
  }, 'https://api.propertyconnect.example/');

  await client.api.get('/properties');

  assert.equal(requests[0].url, 'https://api.propertyconnect.example/api/properties');
  assert.equal(requests[0].options.credentials, 'include');
  assert.equal(
    client.api.resolveAssetUrl('/uploads/properties/house.webp'),
    'https://api.propertyconnect.example/uploads/properties/house.webp'
  );
  assert.equal(
    client.api.resolveAssetUrl('https://cdn.example/house.webp'),
    'https://cdn.example/house.webp'
  );
});
