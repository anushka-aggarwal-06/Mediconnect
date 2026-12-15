import api from './api';
export const book = (body) => api.post('/appointments', body).then((r) => r.data.appointment);              // pay at clinic
export const hold = (body) => api.post('/appointments/hold', body).then((r) => r.data);                      // step 1 of paid booking
export const confirm = (id, body) => api.post(`/appointments/${id}/confirm`, body).then((r) => r.data.appointment);
export const mine = (params) => api.get('/appointments/my', { params }).then((r) => r.data);
export const forDoctor = (params) => api.get('/appointments/doctor', { params }).then((r) => r.data);
export const all = (params) => api.get('/appointments', { params }).then((r) => r.data);
export const get = (id) => api.get(`/appointments/${id}`).then((r) => r.data.appointment);
export const cancelPreview = (id) => api.get(`/appointments/${id}/cancel-preview`).then((r) => r.data);
export const cancel = (id, reason) => api.patch(`/appointments/${id}/cancel`, { reason }).then((r) => r.data);
export const reschedule = (id, body) => api.patch(`/appointments/${id}/reschedule`, body).then((r) => r.data.appointment);
export const setStatus = (id, status, notes) => api.patch(`/appointments/${id}/status`, { status, notes }).then((r) => r.data.appointment);
export const prescribe = (id, body) => api.post(`/appointments/${id}/prescription`, body).then((r) => r.data.appointment);
export const review = (id, body) => api.post(`/appointments/${id}/review`, body).then((r) => r.data);
export const documents = (id) => api.get(`/appointments/${id}/documents`).then((r) => r.data.documents);
// signed prescription PDF (fetched with the token, then saved by the browser)
export async function downloadPrescription(appt) {
  const res = await api.get(`/prescriptions/${appt.id}/pdf`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a'); a.href = url; a.download = `prescription-${appt.prescription?.code || appt.id}.pdf`; a.click();
  URL.revokeObjectURL(url);
}
