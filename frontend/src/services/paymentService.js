import api from './api';
export const config = () => api.get('/payments/config').then((r) => r.data);
export const createOrder = (appointmentId) => api.post('/payments/order', { appointmentId }).then((r) => r.data.order);
export const mockPay = (orderId) => api.post('/payments/mock/pay', { orderId }).then((r) => r.data);   // fake gateway (demo)
export const mine = (params) => api.get('/payments/my', { params }).then((r) => r.data);
// Real Razorpay: load checkout.js on demand
export function loadRazorpay() {
  if (window.Razorpay) return Promise.resolve(window.Razorpay);
  return new Promise((resolve, reject) => {
    const s = document.createElement('script'); s.src = 'https://checkout.razorpay.com/v1/checkout.js';
    s.onload = () => resolve(window.Razorpay); s.onerror = () => reject(new Error('Could not load Razorpay')); document.body.appendChild(s);
  });
}
