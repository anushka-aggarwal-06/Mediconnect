import api from './api';
export const me = () => api.get('/records/me').then((r) => r.data);
export const update = (body) => api.put('/records/me', body).then((r) => r.data.record);
export const patientSummary = (patientId) => api.get(`/records/patient/${patientId}`).then((r) => r.data.summary);
