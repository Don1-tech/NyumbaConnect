const counties = require('../../shared/kenya-locations');

function normalize(value) {
  return String(value || '').trim().toLocaleLowerCase('en');
}

function findCounty(value) {
  const key = normalize(value);
  return counties.find(county =>
    [county.code, county.id, county.name, county.canonicalName, ...county.aliases]
      .some(candidate => normalize(candidate) === key)
  ) || null;
}

function resolveLocation(countyValue, subCountyValue) {
  const county = findCounty(countyValue);
  if (!county) return { error: 'Select a valid county' };
  if (subCountyValue == null || String(subCountyValue).trim() === '') {
    return { county, subCounty: null };
  }

  const key = normalize(subCountyValue);
  const subCounty = county.subCounties.find(item =>
    [item.id, item.name, item.canonicalName, ...item.aliases]
      .some(candidate => normalize(candidate) === key)
  );
  if (!subCounty) return { error: 'Select a sub-county within the selected county' };
  return { county, subCounty };
}

module.exports = { counties, findCounty, resolveLocation };
