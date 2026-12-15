/**
 * Favourites, viewings, enquiries — backend API
 */
const Favourites = {
  async list() {
    const res = await API.get('/favourites');
    return res.data || [];
  },

  async add(propertyId) {
    return API.post('/favourites/' + propertyId, {});
  },

  async remove(propertyId) {
    return API.del('/favourites/' + propertyId);
  },

  async toggle(propertyId, currentlyFavourite) {
    if (currentlyFavourite) {
      await this.remove(propertyId);
      return false;
    }
    await this.add(propertyId);
    return true;
  }
};

const Viewings = {
  async create(payload) {
    const res = await API.post('/viewings', payload);
    return res.data;
  },
  async mine() {
    const res = await API.get('/viewings/mine');
    return res.data || [];
  },
  async updateStatus(id, body) {
    const res = await API.patch('/viewings/' + id + '/status', body);
    return res.data;
  },
  async cancel(id) {
    const res = await API.post('/viewings/' + id + '/cancel', {});
    return res.data;
  }
};

const Enquiries = {
  async create(payload) {
    const res = await API.post('/enquiries', payload);
    return res.data;
  },
  async mine() {
    const res = await API.get('/enquiries/mine');
    return res.data || [];
  },
  async updateStatus(id, status) {
    const res = await API.patch('/enquiries/' + id + '/status', { status });
    return res.data;
  }
};

const NotificationsAPI = {
  async list() {
    const res = await API.get('/notifications');
    return res.data || [];
  },
  async unreadCount() {
    const res = await API.get('/notifications/unread-count');
    return res.count || 0;
  },
  async markRead(id) {
    return API.patch('/notifications/' + id + '/read', {});
  },
  async markAllRead() {
    return API.patch('/notifications/read-all', {});
  }
};

// Global fav button handler
document.addEventListener('click', async (e) => {
  const btn = e.target.closest('[data-fav]');
  if (!btn) return;
  e.preventDefault();
  e.stopPropagation();
  if (!Auth.isLoggedIn()) {
    Utils.toast('Please log in to save favourites.', 'warning');
    setTimeout(() => window.location.href = '/auth/login.html', 800);
    return;
  }
  const propId = btn.dataset.fav;
  const wasActive = btn.classList.contains('active');
  try {
    const nowFav = await Favourites.toggle(propId, wasActive);
    btn.classList.toggle('active', nowFav);
    Utils.toast(nowFav ? 'Added to favourites' : 'Removed from favourites', 'success');
  } catch (err) {
    Utils.toast(err.message || 'Could not update favourites', 'error');
  }
});
