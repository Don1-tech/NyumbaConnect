const assert = require('node:assert/strict');
const { counties, findCounty, resolveLocation } = require('../server/services/locations');

const expectedCountyNames = [
  'Mombasa', 'Kwale', 'Kilifi', 'Tana River', 'Lamu', 'Taita–Taveta', 'Garissa',
  'Wajir', 'Mandera', 'Marsabit', 'Isiolo', 'Meru', 'Tharaka–Nithi', 'Embu',
  'Kitui', 'Machakos', 'Makueni', 'Nyandarua', 'Nyeri', 'Kirinyaga', "Murang'a",
  'Kiambu', 'Turkana', 'West Pokot', 'Samburu', 'Trans Nzoia', 'Uasin Gishu',
  'Elgeyo–Marakwet', 'Nandi', 'Baringo', 'Laikipia', 'Nakuru', 'Narok', 'Kajiado',
  'Kericho', 'Bomet', 'Kakamega', 'Vihiga', 'Bungoma', 'Busia', 'Siaya', 'Kisumu',
  'Homa Bay', 'Migori', 'Kisii', 'Nyamira', 'Nairobi City'
];
const expectedSubCountyCounts = {
  '001': 6, '002': 5, '003': 7, '004': 3, '005': 2, '006': 4, '007': 7,
  '008': 8, '009': 7, '010': 6, '011': 3, '012': 11, '013': 5, '014': 4,
  '015': 21, '016': 9, '017': 11, '018': 10, '019': 8, '020': 5, '021': 9,
  '022': 13, '023': 7, '024': 5, '025': 3, '026': 5, '027': 6, '028': 4,
  '029': 6, '030': 7, '031': 5, '032': 11, '033': 6, '034': 7, '035': 6,
  '036': 5, '037': 13, '038': 5, '039': 10, '040': 7, '041': 6, '042': 7,
  '043': 8, '044': 10, '045': 15, '046': 5, '047': 17
};

assert.equal(counties.length, 47);
assert.deepEqual(counties.map(county => county.name), expectedCountyNames);
assert.deepEqual(
  Object.fromEntries(counties.map(county => [county.code, county.subCounties.length])),
  expectedSubCountyCounts
);
assert.equal(counties.reduce((total, county) => total + county.subCounties.length, 0), 350);

const ids = counties.flatMap(county => [county.id, ...county.subCounties.map(item => item.id)]);
assert.equal(new Set(ids).size, ids.length);
assert.ok(counties.every(county => county.code && county.active && county.subCounties.length > 0));
assert.ok(counties.every(county => county.subCounties.every(item => item.id && item.canonicalName && item.active)));

assert.equal(findCounty('Nairobi').code, '047');
assert.equal(findCounty('Taita-Taveta').code, '006');
assert.ok(counties.find(county => county.code === '007').subCounties.some(item => item.name === 'Garissa Township (Dujis)'));
assert.ok(counties.find(county => county.code === '047').subCounties.some(item => item.name === 'Lang\'ata'));
assert.equal(resolveLocation('047', 'Westlands').subCounty.id, 'KE-047-17');
assert.equal(resolveLocation('Mombasa', 'Westlands').error, 'Select a sub-county within the selected county');
assert.equal(resolveLocation('unknown', 'Westlands').error, 'Select a valid county');

console.log('Kenya location catalog: 47 counties and 350 sub-counties verified.');
