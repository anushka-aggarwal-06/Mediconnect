export const todayStr = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD (local)
export const formatDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const formatTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const STATUS_COLORS = { held: 'info', pending: 'warning', confirmed: 'primary', completed: 'success', cancelled: 'secondary', rejected: 'danger' };
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

// ---- v3 helpers ----
export const formatDateTime = (iso) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
export const formatCountdown = (seconds) => { const s = Math.max(Math.floor(seconds), 0); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
export const timeAgo = (iso, now = Date.now()) => {
  const s = Math.round((now - new Date(iso).getTime()) / 1000);
  if (s < 60) return 'just now'; if (s < 3600) return `${Math.floor(s / 60)} min ago`; if (s < 86400) return `${Math.floor(s / 3600)} h ago`; return `${Math.floor(s / 86400)} d ago`;
};
export const PAYMENT_COLORS = { unpaid: 'secondary', paid: 'success', refunded: 'info', partial_refund: 'info' };
