import { io } from 'socket.io-client';
import api, { SOCKET_URL } from './api';
export const token = (appointmentId) => api.post(`/consults/${appointmentId}/token`).then((r) => r.data);
export const messages = (appointmentId) => api.get(`/consults/${appointmentId}/messages`).then((r) => r.data.messages);
export const uploadFile = (appointmentId, file, onProgress) => {
  const f = new FormData(); f.append('file', file); f.append('title', file.name);
  return api.post(`/consults/${appointmentId}/files`, f, { onUploadProgress: (e) => e.total && onProgress?.(Math.round((e.loaded * 100) / e.total)) }).then((r) => r.data.document);
};
// Socket.io connection authenticated with the short-lived ROOM token (not the login token)
export const connect = (roomToken) => io(SOCKET_URL || undefined, { auth: { token: roomToken }, transports: ['websocket', 'polling'], reconnectionAttempts: 5 });
