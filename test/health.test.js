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
  assert.equal(response.body.service,'nyumbaconnect');
  assert.equal(typeof response.body.time,'string');
});

test('GET /api/ready reports unavailable database without DATABASE_URL',async()=>{
  delete process.env.DATABASE_URL;
  const response=await request(app).get('/api/ready');
  assert.equal(response.status,503);
  assert.equal(response.body.database,'unavailable');
});
