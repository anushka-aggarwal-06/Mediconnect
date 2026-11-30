export const todayStr = () => new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD (local)
export const formatDate = (iso) => new Date(iso + 'T00:00:00').toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' });
export const formatTime = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return `${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'}`; };
export const rupees = (n) => `₹${Number(n || 0).toLocaleString('en-IN')}`;
export const STATUS_COLORS = { pending: 'warning', confirmed: 'primary', completed: 'success', cancelled: 'secondary', rejected: 'danger' };
export const DAY_NAMES = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
