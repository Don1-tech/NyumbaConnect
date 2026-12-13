const test=require('node:test');
const assert=require('node:assert/strict');
const {normalizePhone}=require('../server/services/mpesa');

test('normalizes Kenyan M-Pesa phone formats',()=>{
  assert.equal(normalizePhone('0712345678'),'254712345678');
  assert.equal(normalizePhone('+254 712 345 678'),'254712345678');
  assert.equal(normalizePhone('254712345678'),'254712345678');
});

test('rejects invalid Kenyan M-Pesa phone formats',()=>{
  assert.throws(()=>normalizePhone('12345'));
  assert.throws(()=>normalizePhone('0612345678'));
});
