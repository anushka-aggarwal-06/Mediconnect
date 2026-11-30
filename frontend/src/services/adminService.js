import api from './api';
export const users = (params) => api.get('/users', { params }).then((r) => r.data);
export const updateUser = (id, body) => api.patch(`/users/${id}`, body).then((r) => r.data.user);
export const deleteUser = (id) => api.delete(`/users/${id}`).then((r) => r.data);
export const summary = () => api.get('/reports/summary').then((r) => r.data);
export const byDoctor = () => api.get('/reports/by-doctor').then((r) => r.data.rows);
export const monthly = () => api.get('/reports/monthly').then((r) => r.data.rows);
