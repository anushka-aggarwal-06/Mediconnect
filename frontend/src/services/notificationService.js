import api from './api';
export const list = (params) => api.get('/notifications', { params }).then((r) => r.data);
export const markRead = (id) => api.patch(`/notifications/${id}/read`).then((r) => r.data);
export const readAll = () => api.post('/notifications/read-all').then((r) => r.data);
