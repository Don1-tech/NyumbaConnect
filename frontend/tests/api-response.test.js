const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '../js/api.js'), 'utf8') + '\nthis.testAPI = API;';

function createApi(response) {
  const storage = {
    getItem() { return null; },
    setItem() {},
    removeItem() {}
  };
  const context = {
    CONFIG: {
      API_BASE: 'https://api.example.test/api',
      TOKEN_KEY: 'access',
      REFRESH_TOKEN_KEY: 'refresh',
      USER_KEY: 'user'
    },
    FormData: class FormData {},
    localStorage: storage,
    sessionStorage: storage,
    fetch: async () => response,
    location: { pathname: '/login', search: '' },
    window: {}
  };
  vm.runInNewContext(source, context);
  return context.testAPI;
}

function makeResponse({ status = 200, contentType = 'application/json', body = '' } = {}) {
  return {
    ok: status >= 200 && status < 300,
    status,
    statusText: '',
    headers: { get: name => name === 'content-type' ? contentType : null },
    text: async () => body
  };
}

test('API client reports empty, non-JSON, and malformed successful responses explicitly', async () => {
  await assert.rejects(
    createApi(makeResponse({ body: '' })).get('/auth/login'),
    { message: 'The server returned an empty response.' }
  );
  await assert.rejects(
    createApi(makeResponse({ contentType: 'text/html', body: '<html>ok</html>' })).get('/auth/login'),
    { message: 'The server returned a non-JSON response.' }
  );
  await assert.rejects(
    createApi(makeResponse({ body: '{invalid' })).get('/auth/login'),
    { message: 'The server returned an invalid response.' }
  );
});

test('API client accepts JSON and legitimate no-content responses', async () => {
  const response = createApi(makeResponse({
    contentType: 'application/problem+json',
    body: '{"ok":true}'
  }));
  assert.equal((await response.get('/auth/login')).ok, true);

  const noContent = createApi(makeResponse({ status: 204, body: '' }));
  assert.equal(await noContent.get('/auth/logout'), null);
});
