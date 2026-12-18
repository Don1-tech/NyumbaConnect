(function (root) {
  const counties = root.PROPERTY_CONNECT_LOCATIONS;
  if (!Array.isArray(counties)) {
    throw new Error('The Kenya location catalog must be loaded before js/locations.js');
  }

  function addOption(select, value, label) {
    const option = document.createElement('option');
    option.value = value;
    option.textContent = label;
    select.appendChild(option);
  }

  function bindCountySubCounty(countySelect, subCountySelect, options) {
    if (!countySelect || !subCountySelect) return;
    const settings = options || {};

    function updateSubCounties(selectedId) {
      subCountySelect.replaceChildren();
      addOption(subCountySelect, '', settings.subCountyPlaceholder || 'Select sub-county');
      const county = counties.find(item => item.code === countySelect.value);
      if (county) {
        county.subCounties.forEach(item => addOption(subCountySelect, item.id, item.name));
      }
      subCountySelect.disabled = !county;
      if (selectedId && Array.from(subCountySelect.options).some(option => option.value === selectedId)) {
        subCountySelect.value = selectedId;
      }
    }

    countySelect.replaceChildren();
    addOption(countySelect, '', settings.countyPlaceholder || 'Select county');
    counties.forEach(county => addOption(countySelect, county.code, county.name));
    countySelect.addEventListener('change', () => updateSubCounties(''));

    const selectedCounty = settings.countyCode || '';
    if (selectedCounty && counties.some(county => county.code === selectedCounty)) {
      countySelect.value = selectedCounty;
    }
    updateSubCounties(settings.subCountyId || '');
  }

  root.NyumbaLocations = { counties, bindCountySubCounty };
})(window);
