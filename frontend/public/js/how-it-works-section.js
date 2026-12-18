const journeys = [
  {
    id: 'seekers',
    eyebrow: 'For renters and buyers',
    title: 'Find a home that fits your next chapter',
    description: 'From the first search to the follow-up, keep your property search clear and organised.',
    cards: [
      { icon: 'account', title: 'Create your account', description: 'Register as a renter or buyer and set up your customer account.' },
      { icon: 'search', title: 'Discover properties', description: 'Explore published rental and sale listings from landlords and authorised property sellers.' },
      { icon: 'filters', title: 'Search your way', description: 'Narrow results by county, sub-county, budget, property category and available filters.' },
      { icon: 'property', title: 'Explore the details', description: 'Review the photos, price, location and other information provided for each listing.' },
      { icon: 'favourite', title: 'Save your favourites', description: 'Keep properties on your shortlist and revisit them through your account.' },
      { icon: 'enquiry', title: 'Contact the landlord', description: 'Send a question to the landlord or authorised representative through the listing.' },
      { icon: 'viewing', title: 'Request a viewing', description: 'Submit a preferred viewing time and keep track of the request in your account.' },
      { icon: 'follow-up', title: 'Follow up', description: 'Review your enquiry and viewing-request updates from your customer dashboard.' }
    ]
  },
  {
    id: 'landlords',
    eyebrow: 'For landlords and property sellers',
    title: 'Manage your properties with confidence',
    description: 'Create an eligible account, publish accurate listings and keep customer conversations in one place.',
    cards: [
      { icon: 'account', title: 'Register your account', description: 'Create a landlord or authorised-agent account using the existing registration flow.' },
      { icon: 'verification', title: 'Complete verification', description: 'Provide the requested identity and authority details for review before account activation.' },
      { icon: 'plan', title: 'Choose your plan', description: 'Review the rental or sale plan and entitlement shown for your verified account.' },
      { icon: 'listing', title: 'Create your listing', description: 'Add the property title, description, location, price and other required details.' },
      { icon: 'photos', title: 'Upload photographs', description: 'Add clear, current photographs of the actual property you are advertising.' },
      { icon: 'enquiry', title: 'Manage enquiries', description: 'Review customer questions and respond to enquiries from your landlord dashboard.' },
      { icon: 'viewing', title: 'Arrange viewings', description: 'Review incoming viewing requests and manage their status from your account.' },
      { icon: 'manage', title: 'Manage your properties', description: 'Update listing information and availability using the property-management tools.' }
    ]
  }
];

const icons = {
  account: '<circle cx="12" cy="8" r="4"/><path d="M5 21a7 7 0 0 1 14 0"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-4-4"/>',
  filters: '<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2"/><circle cx="15" cy="12" r="2"/><circle cx="8" cy="18" r="2"/>',
  property: '<path d="m3 10 9-7 9 7"/><path d="M5 9v12h14V9M9 21v-7h6v7"/>',
  favourite: '<path d="M20.8 4.6a5.5 5.5 0 0 0-7.8 0L12 5.7l-1.1-1.1a5.5 5.5 0 0 0-7.8 7.8l1.1 1.1L12 21l7.8-7.5 1.1-1.1a5.5 5.5 0 0 0-.1-7.8Z"/>',
  enquiry: '<path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/>',
  viewing: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 11h18M8 15h3"/>',
  'follow-up': '<path d="m5 12 4 4L19 6"/><path d="M21 12a9 9 0 1 1-2.6-6.4"/>',
  verification: '<path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10Z"/><path d="m9 12 2 2 4-4"/>',
  plan: '<path d="M3 7h18v13H3z"/><path d="M16 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v2M3 12h18"/><path d="M16 16h2"/>',
  listing: '<path d="M3 21h18M5 21V7l7-4 7 4v14"/><path d="M9 10h.01M15 10h.01M9 14h.01M15 14h.01M10 21v-4h4v4"/>',
  photos: '<path d="M14 4h-4l-2 3H4a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h16a2 2 0 0 0 2-2V9a2 2 0 0 0-2-2h-4z"/><circle cx="12" cy="13" r="3"/>',
  manage: '<path d="M9 5H5a2 2 0 0 0-2 2v12a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V7a2 2 0 0 0-2-2h-4"/><path d="M9 3h6v4H9zM8 13h8M8 17h5"/>'
};

function renderCards(cards) {
  return cards.map(card => `
    <article class="how-card">
      <span class="how-card-icon" aria-hidden="true">
        <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${icons[card.icon]}</svg>
      </span>
      <h4>${card.title}</h4>
      <p>${card.description}</p>
    </article>
  `).join('');
}

class NyumbaHowItWorksSection extends HTMLElement {
  connectedCallback() {
    if (this.dataset.ready === 'true') return;
    this.dataset.ready = 'true';
    this.innerHTML = `
      <section class="how-works-section" aria-labelledby="how-works-heading">
        <div class="page-width">
          <header class="how-works-intro">
            <p class="how-works-eyebrow">HOW PROPERTYCONNECT WORKS</p>
            <h2 id="how-works-heading">Finding the right property, made simpler.</h2>
            <p>PropertyConnect brings people looking for a home together with landlords and authorised property sellers. Here is what to expect at each stage.</p>
          </header>
          ${journeys.map(journey => `
            <section class="how-journey" aria-labelledby="journey-${journey.id}-heading">
              <header class="how-journey-heading">
                <div>
                  <p class="how-works-eyebrow">${journey.eyebrow}</p>
                  <h3 id="journey-${journey.id}-heading">${journey.title}</h3>
                </div>
                <p>${journey.description}</p>
              </header>
              <div class="how-card-grid">${renderCards(journey.cards)}</div>
            </section>
          `).join('')}
        </div>
      </section>
    `;
  }
}

if (!customElements.get('nc-how-it-works-section')) {
  customElements.define('nc-how-it-works-section', NyumbaHowItWorksSection);
}
