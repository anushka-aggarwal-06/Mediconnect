import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// PROXY: development me browser /api par request bhejta hai aur Vite use backend (5001) tak pahuncha deta hai.
// Isse CORS ka jhanjhat dev me nahi aata. Production me VITE_API_URL me full backend URL do.
export default defineConfig({
  plugins: [react()],
  server: { port: 5173, proxy: { '/api': 'http://localhost:5001', '/uploads': 'http://localhost:5001', '/socket.io': { target: 'http://localhost:5001', ws: true } } },
  test: { environment: 'jsdom', globals: true, setupFiles: './src/test/setup.js' },
});
