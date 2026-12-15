/**
 * Properties — backend API
 */
const Properties = {
  async search(filters = {}) {
    const params = new URLSearchParams();
    Object.entries(filters).forEach(([k, v]) => {
      if (v == null || v === '') return;
      if (Array.isArray(v)) v.forEach(x => params.append(k, x));
      else params.set(k, v);
    });
    const qs = params.toString();
    const res = await API.get('/properties' + (qs ? '?' + qs : ''));
    return res;
  },

  async getById(id) {
    const res = await API.get('/properties/' + id);
    return res.data;
  },

  async getMine() {
    const res = await API.get('/properties/mine');
    return res.data;
  },

  async create(data) {
    const res = await API.post('/properties', data);
    return res.data;
  },

  async update(id, data) {
    const res = await API.patch('/properties/' + id, data);
    return res.data;
  },

  async remove(id) {
    return API.del('/properties/' + id);
  },

  async publish(id) {
    const res = await API.post('/properties/' + id + '/publish', {});
    return res.data;
  },

  async unpublish(id) {
    const res = await API.post('/properties/' + id + '/unpublish', {});
    return res.data;
  },

  async uploadImages(id, files) {
    const fd = new FormData();
    for (const f of files) fd.append('images', f);
    return API.request('/properties/' + id + '/images', { method: 'POST', body: fd });
  }
};
