import api from './api';
export const login = (body) => api.post('/auth/login', body).then((r) => r.data);
export const register = (body) => api.post('/auth/register', body).then((r) => r.data);
export const me = () => api.get('/auth/me').then((r) => r.data);
export const updateProfile = (body) => api.put('/auth/me', body).then((r) => r.data);
export const changePassword = (body) => api.patch('/auth/password', body).then((r) => r.data);
export const uploadAvatar = (file) => { const f = new FormData(); f.append('avatar', file); return api.post('/auth/me/avatar', f).then((r) => r.data); };
