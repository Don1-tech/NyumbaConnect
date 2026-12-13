import React, { useEffect, useState } from 'react';
import '../shared/kenya-locations.js';
import '../js/how-it-works-section.js';
import HeroSlideshow from './HeroSlideshow.jsx';
import HomeLoadingScreen from './HomeLoadingScreen.jsx';
import neighborhoodImage from '../assets/images/image_20261213_213341.jpg';
import apartmentImage from '../assets/images/editorial-apartment.jpg';
import livingRoomImage from '../assets/images/hero-living-room.jpg';
import contemporaryHomeImage from '../assets/images/hero-contemporary-home.jpg';
import modernVillaImage from '../assets/images/hero-modern-villa.jpg';

const COUNTIES = window.NYUMBA_CONNECT_LOCATIONS || [];

const CATEGORIES = [
  { title: 'Houses', types: ['bungalow', 'maisonette', 'villa'], detail: 'Standalone homes and townhouses', icon: 'home' },
  { title: 'Apartments', types: ['studio', '1bed', '2bed', '3bed', 'serviced_apt'], detail: 'Apartments for different needs', icon: 'townhouse' },
  { title: 'Bedsitters & studios', types: ['bedsitter', 'studio'], detail: 'Compact, practical spaces', icon: 'apartment' },
  { title: 'Commercial', types: ['shop', 'office'], detail: 'Workspaces and business premises', icon: 'townhouse' },
  { title: 'Land', types: ['land'], detail: 'Plots and land for sale', icon: 'land', purpose: 'sale' }
];

const AREAS = [
  { name: 'Tatu City', county: 'Kiambu', countyCode: '022', image: modernVillaImage },
  { name: 'Kilimani', county: 'Nairobi City', countyCode: '047', image: apartmentImage },
  { name: 'Karen', county: 'Nairobi City', countyCode: '047', image: contemporaryHomeImage },
  { name: 'Nyali', county: 'Mombasa', countyCode: '001', image: livingRoomImage }
];

function Icon({ name, size = 20, className = '' }) {
  const paths = {
    bed: <><path d="M2 4v16" /><path d="M2 8h18a2 2 0 0 1 2 2v10" /><path d="M2 17h20" /><path d="M6 8v9" /></>,
    check: <><path d="m5 12 4 4L19 6" /></>,
    home: <><path d="m3 10 9-7 9 7" /><path d="M5 9v12h14V9" /><path d="M9 21v-7h6v7" /></>,
    key: <><circle cx="8" cy="15" r="5" /><path d="m11.5 11.5 8-8 2 2-2 2 2 2-3 3-2-2-2 2" /></>,
    location: <><path d="M20 10c0 5-8 12-8 12S4 15 4 10a8 8 0 1 1 16 0Z" /><circle cx="12" cy="10" r="2.5" /></>,
    search: <><circle cx="11" cy="11" r="7" /><path d="m20 20-4-4" /></>,
    shield: <><path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z" /><path d="m9 12 2 2 4-4" /></>,
    townhouse: <><path d="M3 21h18" /><path d="M5 21V8l7-5 7 5v13" /><path d="M9 21v-6h6v6" /><path d="M9 10h.01M15 10h.01" /></>,
    land: <><path d="m3 17 6-6 4 4 8-9" /><path d="M14 6h7v7" /><path d="M3 21h18" /></>,
    user: <><circle cx="12" cy="8" r="4" /><path d="M5 21a7 7 0 0 1 14 0" /></>
  };

  return (
    <svg
      className={className}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.7"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {paths[name] || paths.home}
    </svg>
  );
}

function PropertyCard({ property }) {
  const [imageFailed, setImageFailed] = useState(false);
  const image = property.coverImage || property.images?.[0];
  const location = [...new Set([property.estate, property.town, property.county].filter(Boolean))].join(', ');
  const price = new Intl.NumberFormat('en-KE', { maximumFractionDigits: 0 }).format(property.price || 0);

  return (
    <a className="property-card" href={`/property-details.html?id=${encodeURIComponent(property.id)}`}>
      <div className={`property-photo${!image || imageFailed ? ' image-error' : ''}`}>
        {image && !imageFailed ? (
          <img
            src={image}
            alt={property.title}
            loading="lazy"
            onError={() => setImageFailed(true)}
          />
        ) : <span className="image-fallback">Image unavailable</span>}
        <span className="photo-tag">{property.purpose === 'sale' ? 'For sale' : 'For rent'}</span>
      </div>
      <div className="property-info">
        <div className="property-price">KES {price}<span>{property.purpose === 'sale' ? '' : ' / month'}</span></div>
        <h3>{property.title}</h3>
        <p className="property-location"><Icon name="location" size={15} />{location || 'Kenya'}</p>
        <div className="property-facts">
          {property.bedrooms != null && <span><Icon name="bed" size={16} />{property.bedrooms === 0 ? 'Studio' : `${property.bedrooms} beds`}</span>}
          {property.bathrooms != null && <span>{property.bathrooms} baths</span>}
          {property.verified && <span className="verified-fact"><Icon name="shield" size={15} />Verified</span>}
        </div>
      </div>
    </a>
  );
}

function PropertySkeleton() {
  return (
    <div className="property-skeleton" aria-hidden="true">
      <div className="skeleton-photo" />
      <div className="skeleton-line skeleton-price" />
      <div className="skeleton-line skeleton-title" />
      <div className="skeleton-line skeleton-location" />
    </div>
  );
}

function HomePage() {
  const [purpose, setPurpose] = useState('rent');
  const [introState, setIntroState] = useState('loading');
  const [properties, setProperties] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  const [selectedCountyCode, setSelectedCountyCode] = useState('');
  const [selectedSubCountyId, setSelectedSubCountyId] = useState('');

  useEffect(() => {
    let revealTimer;
    let removeTimer;
    const introDuration = 2000;
    const fadeDuration = 200;

    function showIntro() {
      window.clearTimeout(revealTimer);
      window.clearTimeout(removeTimer);
      setIntroState('loading');
      if (!window.location.hash) window.scrollTo(0, 0);
      revealTimer = window.setTimeout(() => {
        setIntroState('exiting');
        removeTimer = window.setTimeout(() => setIntroState('done'), fadeDuration);
      }, introDuration - fadeDuration);
    }

    function handlePageShow(event) {
      if (event.persisted) showIntro();
    }

    showIntro();
    window.addEventListener('pageshow', handlePageShow);
    return () => {
      window.clearTimeout(revealTimer);
      window.clearTimeout(removeTimer);
      window.removeEventListener('pageshow', handlePageShow);
    };
  }, []);

  useEffect(() => {
    if (window.location.hash !== '#how-it-works') return undefined;
    const timer = window.setTimeout(() => {
      document.getElementById('how-it-works')?.scrollIntoView({ block: 'start' });
    }, 2000);
    return () => window.clearTimeout(timer);
  }, []);

  useEffect(() => {
    if (introState === 'done') return undefined;
    document.body.classList.add('home-intro-active');
    return () => document.body.classList.remove('home-intro-active');
  }, [introState]);

  useEffect(() => {
    const controller = new AbortController();

    async function loadFeatured() {
      setLoading(true);
      setError('');
      try {
        const response = await fetch('/api/properties?sort=views&limit=6', { signal: controller.signal });
        if (!response.ok) throw new Error(`Listings request failed (${response.status})`);
        const result = await response.json();
        if (!Array.isArray(result.data)) throw new Error('The listings response was not in the expected format.');
        setProperties(result.data);
      } catch (requestError) {
        if (requestError.name !== 'AbortError') {
          setError('We couldn’t load the latest properties. Please try again in a moment.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    loadFeatured();
    return () => controller.abort();
  }, [retry]);

  function exploreLocation(event) {
    event.preventDefault();
    const params = new URLSearchParams();
    if (selectedCountyCode) params.set('countyCode', selectedCountyCode);
    if (selectedSubCountyId) params.set('subCountyId', selectedSubCountyId);
    window.location.href = `/browse.html?${params.toString()}`;
  }

  return (
    <>
      {introState !== 'done' && <HomeLoadingScreen exiting={introState === 'exiting'} />}
      <div
        className="site-shell"
        aria-hidden={introState !== 'done'}
        inert={introState !== 'done' ? '' : undefined}
      >
        <nc-public-navbar />

      <main>
        <section className="hero">
          <HeroSlideshow />
          <div className="hero-inner page-width">
            <div className="hero-copy">
              <h1>Find a home<br />for your <em>next chapter.</em></h1>
              <p className="hero-description">
                Search real rental and sale listings across Kenya, compare the details, and take the next step when a place feels right.
              </p>
              <div className="hero-quick-actions">
                <a className="button button-search" href="/browse.html">Explore properties</a>
                <a className="hero-secondary-link" href="/rent">Find a rental</a>
                <a className="hero-secondary-link" href="/buy">Find a home to buy</a>
              </div>

              <form className="search-panel" action="/browse.html" method="get">
                <div className="search-tabs" role="group" aria-label="What are you looking for?">
                  <button
                    className={purpose === 'rent' ? 'search-tab active' : 'search-tab'}
                    type="button"
                    aria-pressed={purpose === 'rent'}
                    onClick={() => setPurpose('rent')}
                  >
                    <Icon name="key" size={16} /> Rent
                  </button>
                  <button
                    className={purpose === 'sale' ? 'search-tab active' : 'search-tab'}
                    type="button"
                    aria-pressed={purpose === 'sale'}
                    onClick={() => setPurpose('sale')}
                  >
                    <Icon name="home" size={16} /> Buy
                  </button>
                </div>
                <input type="hidden" name="purpose" value={purpose} />
                <div className="search-fields">
                  <label className="search-field location-field">
                    <span>Location</span>
                    <select name="county" defaultValue="">
                      <option value="">All of Kenya</option>
                      {COUNTIES.map((county) => <option key={county.code} value={county.code}>{county.name}</option>)}
                    </select>
                  </label>
                  <label className="search-field keyword-field">
                    <span>Neighbourhood or keyword</span>
                    <input type="search" name="q" placeholder="e.g. Kilimani, 2 bedroom" />
                  </label>
                  <button className="button button-search" type="submit">
                    <Icon name="search" size={19} /><span>Find a home</span>
                  </button>
                </div>
              </form>

            </div>

          </div>
        </section>

        <section className="trust-strip" aria-label="NyumbaConnect benefits">
          <div className="page-width trust-items">
            <div><Icon name="shield" size={19} /><span>Landlord verification process</span></div>
            <span className="trust-divider" />
            <div><Icon name="home" size={19} /><span>County-based discovery</span></div>
            <span className="trust-divider" />
            <div><Icon name="check" size={19} /><span>Enquiries and viewing requests</span></div>
          </div>
        </section>

        <section className="section-block page-width" id="featured">
          <div className="section-heading">
            <div>
              <h2>Places worth a closer look</h2>
              <p>Browse currently published listings from across Kenya.</p>
            </div>
            <a className="text-link" href="/browse.html">Explore all homes</a>
          </div>

          {loading && (
            <div className="property-grid" aria-label="Loading featured properties">
              {Array.from({ length: 3 }, (_, index) => <PropertySkeleton key={index} />)}
            </div>
          )}
          {!loading && error && (
            <div className="listings-message" role="alert">
              <p>{error}</p>
              <button className="button button-outline" type="button" onClick={() => setRetry((value) => value + 1)}>
                Try again
              </button>
            </div>
          )}
          {!loading && !error && properties.length > 0 && (
            <div className="property-grid">
              {properties.slice(0, 3).map((property) => <PropertyCard key={property.id} property={property} />)}
            </div>
          )}
          {!loading && !error && properties.length === 0 && (
            <div className="listings-message">
              <p>No published properties are available right now. Browse listings again later.</p>
              <a className="button button-outline" href="/browse.html">Browse properties</a>
            </div>
          )}
        </section>

        <section className="category-section">
          <div className="page-width">
            <div className="section-heading">
              <div>
                <h2>What does home look like?</h2>
                <p>Explore a space that fits the way you want to live.</p>
              </div>
              <a className="text-link" href="/browse.html">See every property type</a>
            </div>
            <div className="category-grid">
              {CATEGORIES.map((category) => {
                const params = new URLSearchParams();
                if (category.purpose) params.set('purpose', category.purpose);
                category.types.forEach(type => params.append('type', type));
                return (
                  <a className="category-card" href={`/browse.html?${params.toString()}`} key={category.title}>
                    <span className="category-icon"><Icon name={category.icon} size={22} /></span>
                    <span className="category-text"><strong>{category.title}</strong><small>{category.detail}</small></span>
                  </a>
                );
              })}
            </div>
          </div>
        </section>

        <section className="intent-section page-width">
          <div className="intent-card intent-rent">
            <img src={apartmentImage} alt="Sunlit apartment with a balcony and city views" loading="lazy" />
            <div className="intent-copy">
              <span>RENT IN KENYA</span>
              <h2>Find a place to settle in.</h2>
              <p>Explore rental homes by county, neighbourhood, property type and monthly budget.</p>
              <a className="button button-light" href="/browse.html?purpose=rent">Explore rentals</a>
            </div>
          </div>
          <div className="intent-card intent-buy">
            <img src={contemporaryHomeImage} alt="Contemporary family home surrounded by landscaped gardens" loading="lazy" />
            <div className="intent-copy">
              <span>BUY IN KENYA</span>
              <h2>Discover a home to make your own.</h2>
              <p>Compare available homes and land for sale, with useful property details in one place.</p>
              <a className="button button-light" href="/browse.html?purpose=sale">Explore properties for sale</a>
            </div>
          </div>
        </section>

        <section className="section-block location-section">
          <div className="section-heading page-width">
            <div>
              <h2>Explore Kenya by location</h2>
              <p>Start with any county, then narrow your search to a sub-county.</p>
            </div>
            <a className="text-link" href="/browse.html">Open property search</a>
          </div>
          <form className="location-explorer page-width" onSubmit={exploreLocation}>
            <label>
              <span>County</span>
              <select value={selectedCountyCode} onChange={event => {
                setSelectedCountyCode(event.target.value);
                setSelectedSubCountyId('');
              }}>
                <option value="">Choose from all 47 counties</option>
                {COUNTIES.map(county => <option key={county.code} value={county.code}>{county.name}</option>)}
              </select>
            </label>
            <label>
              <span>Sub-county</span>
              <select value={selectedSubCountyId} disabled={!selectedCountyCode} onChange={event => setSelectedSubCountyId(event.target.value)}>
                <option value="">All sub-counties</option>
                {(COUNTIES.find(county => county.code === selectedCountyCode)?.subCounties || []).map(subCounty => (
                  <option key={subCounty.id} value={subCounty.id}>{subCounty.name}</option>
                ))}
              </select>
            </label>
            <button className="button button-search" type="submit">See properties</button>
          </form>
          <div className="area-grid page-width">
            {AREAS.map((area) => (
              <a className="area-card" href={`/discover?countyCode=${encodeURIComponent(area.countyCode)}&estate=${encodeURIComponent(area.name)}`} key={area.name}>
                <img
                  src={area.image}
                  alt={`Residential property in ${area.name}`}
                  loading="lazy"
                  onError={(event) => { event.currentTarget.style.display = 'none'; }}
                />
                <span className="area-overlay" />
                <span className="area-caption"><span>{area.county}</span><strong>{area.name}</strong></span>
              </a>
            ))}
          </div>
        </section>

        <nc-how-it-works-section id="how-it-works" />

        <section className="benefits-section page-width">
          <div className="benefits-heading">
            <h2>Property discovery, made more organised.</h2>
            <p>Practical tools to help you compare options and move forward with the information available.</p>
          </div>
          <div className="benefits-grid">
            <article><Icon name="location" size={22} /><h3>Search by location</h3><p>Explore county and sub-county options across Kenya.</p></article>
            <article><Icon name="search" size={22} /><h3>Compare property details</h3><p>Review pricing, property type, available amenities and photos.</p></article>
            <article><Icon name="check" size={22} /><h3>Keep your next steps together</h3><p>Save listings, send enquiries and request viewings from your account.</p></article>
          </div>
        </section>

        <section className="landlord-cta-wrap page-width">
          <div className="landlord-cta">
            <div className="cta-copy">
              <h2>Your property has a story.<br />Let’s help people find it.</h2>
              <p>Create an account, complete verification and manage eligible listings once your landlord account is activated.</p>
              <a className="button button-light" href="/auth/register.html?role=landlord">List your property</a>
            </div>
          </div>
        </section>
        <section className="final-cta-section page-width">
          <div>
            <h2>Ready to look for your next place?</h2>
            <p>Browse live listings or create a free account to save homes and contact advertisers.</p>
          </div>
          <div className="final-cta-actions">
            <a className="button button-light" href="/browse.html">Discover properties</a>
            <a className="final-cta-secondary" href="/auth/register.html">Get started</a>
          </div>
        </section>
      </main>

      <nc-public-footer />
      </div>
    </>
  );
}

export default HomePage;
