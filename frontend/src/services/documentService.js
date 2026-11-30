import api from './api';
// onProgress(percent) => upload progress bar ke liye (axios onUploadProgress)
export const upload = ({ file, title, appointment }, onProgress) => {
  const f = new FormData();
  f.append('title', title);
  if (appointment) f.append('appointment', appointment);
  f.append('file', file);
  return api.post('/documents', f, { onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded * 100) / e.total)) }).then((r) => r.data.document);
};
export const mine = (params) => api.get('/documents/my', { params }).then((r) => r.data);
export const remove = (id) => api.delete(`/documents/${id}`).then((r) => r.data);
// File token ke saath fetch karte hain (blob), phir browser me download trigger
export async function download(doc) {
  const res = await api.get(`/documents/${doc.id}/download`, { responseType: 'blob' });
  const url = URL.createObjectURL(res.data);
  const a = document.createElement('a');
  a.href = url; a.download = doc.originalName; a.click();
  URL.revokeObjectURL(url);
}
