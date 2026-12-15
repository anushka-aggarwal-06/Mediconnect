import api from './api';
export const list = (params) => api.get('/doctors', { params }).then((r) => r.data);
export const listAll = (params) => api.get('/doctors/admin/all', { params }).then((r) => r.data); // admin
export const specializations = () => api.get('/doctors/specializations').then((r) => r.data.specializations);
export const get = (id) => api.get(`/doctors/${id}`).then((r) => r.data.doctor);
export const slots = (id, date) => api.get(`/doctors/${id}/slots`, { params: { date } }).then((r) => r.data);
export const myProfile = () => api.get('/doctors/me/profile').then((r) => r.data.doctor);
export const updateMyProfile = (body) => api.put('/doctors/me/profile', body).then((r) => r.data.doctor);
export const updateMyAvailability = (availability) => api.put('/doctors/me/availability', { availability }).then((r) => r.data.doctor);
// admin
export const create = (body) => api.post('/doctors', body).then((r) => r.data.doctor);
export const update = (id, body) => api.put(`/doctors/${id}`, body).then((r) => r.data.doctor);
export const remove = (id) => api.delete(`/doctors/${id}`).then((r) => r.data);
export const filters = () => api.get('/doctors/filters').then((r) => r.data);
export const reviews = (id, params) => api.get(`/doctors/${id}/reviews`, { params }).then((r) => r.data);
export const updateMySchedule = (body) => api.put('/doctors/me/schedule', body).then((r) => r.data);
export const earnings = () => api.get('/doctors/me/earnings').then((r) => r.data);
