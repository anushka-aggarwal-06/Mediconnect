import api from './api';
export const search = (q) => api.get('/medicines', { params: { q, limit: 8 } }).then((r) => r.data.medicines);
