const test=require('node:test');
const assert=require('node:assert/strict');
const request=require('supertest');
process.env.NODE_ENV='test';
process.env.JWT_SECRET='test-secret-that-is-at-least-32-characters';
process.env.LANDLORD_ID_HMAC_KEY='test-hmac-key-that-is-at-least-32-characters';
const app=require('../server/index');

test('GET /api/health returns process liveness',async()=>{
  const response=await request(app).get('/api/health');
  assert.equal(response.status,200);
  assert.equal(response.body.service,'propertyconnect');
  assert.equal(typeof response.body.time,'string');
  assert.match(response.headers['content-security-policy'], /script-src 'self' https:\/\/accounts\.google\.com/);
  assert.match(response.headers['content-security-policy'], /frame-src 'self' https:\/\/accounts\.google\.com/);
  assert.match(response.headers['content-security-policy'], /connect-src 'self' https:\/\/accounts\.google\.com/);
  assert.equal(response.headers['cross-origin-opener-policy'], 'same-origin-allow-popups');
});

test('GET /api/ready reports unavailable database without DATABASE_URL',async()=>{
  delete process.env.DATABASE_URL;
  const response=await request(app).get('/api/ready');
  assert.equal(response.status,503);
  assert.equal(response.body.database,'unavailable');
});

test('frontend origin receives credentialed CORS responses',async()=>{
  const previousOrigin=process.env.CORS_ORIGIN;
  process.env.CORS_ORIGIN='https://frontend.example';
  try{
    const response=await request(app)
      .options('/api/health')
      .set('Origin','https://frontend.example')
      .set('Access-Control-Request-Method','GET');
    assert.equal(response.status,204);
    assert.equal(response.headers['access-control-allow-origin'],'https://frontend.example');
    assert.equal(response.headers['access-control-allow-credentials'],'true');
  }finally{
    if(previousOrigin===undefined)delete process.env.CORS_ORIGIN;
    else process.env.CORS_ORIGIN=previousOrigin;
  }
});

test('backend no longer serves public frontend routes',async()=>{
  const response=await request(app).get('/login');
  assert.equal(response.status,404);
  assert.equal(response.body.error.code,'NOT_FOUND');
});
