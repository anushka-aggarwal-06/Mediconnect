// AXIOS instance: baseURL, token header (request interceptor) aur 401 handling (response interceptor).
import axios from 'axios';

const API = import.meta.env.VITE_API_URL || '/api';
export const ASSET_BASE = API.startsWith('http') ? API.replace(/\/api\/?$/, '') : '';
export const TOKEN_KEY = 'mc_token';
export const assetUrl = (p) => (p ? ASSET_BASE + p : '');

const api = axios.create({ baseURL: API, timeout: 20000 });

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) config.headers.Authorization = `Bearer ${token}`; // JWT har request ke saath
  return config;
});

api.interceptors.response.use((res) => res, (err) => {
  // Token expire / invalid: app ko batao (AuthContext logout kar dega)
  if (err.response?.status === 401 && localStorage.getItem(TOKEN_KEY)) window.dispatchEvent(new Event('auth:expired'));
  return Promise.reject(err);
});

// Server error ko user-friendly text me badalna.
// Dhyan: development me backend band ho to Vite proxy khali 500 bhejta hai (JSON body nahi). Isliye
// "response hai par API ka message nahi" ko bhi "server unreachable" maante hain.
export function getErrorMessage(err) {
  const res = err.response;
  const apiReplied = res && res.data && typeof res.data === 'object' && res.data.message;
  if (!res || (res.status >= 500 && !apiReplied)) {
    return `Cannot reach the server at ${API}. Is the backend running? Start it with "npm start" in the backend folder and check that terminal for errors (often the MongoDB connection).`;
  }
  const { message, errors } = res.data || {};
  return errors?.length ? `${message}: ${errors.join(', ')}` : message || 'Something went wrong';
}
export const getFieldErrors = (err) => err.response?.data?.errors || [];

export default api;

// Socket.io server URL (video consultation). Empty = same origin; the Vite proxy forwards /socket.io in development.
export const SOCKET_URL = import.meta.env.VITE_SOCKET_URL || '';
