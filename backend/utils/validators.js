// Extra validation jo Mongoose schema se nahi hota (date, slot, passwords). Har function errors ki list deta hai.
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
exports.TIME_RE = TIME_RE;
exports.isValidDate = (s) => DATE_RE.test(s) && !Number.isNaN(Date.parse(s + 'T00:00:00'));
exports.todayStr = () => new Date().toLocaleDateString('en-CA');

exports.checkRegister = ({ password }) => {
  const e = [];
  if (!password || password.length < 6) e.push('Password must be at least 6 characters');
  return e;
};
exports.checkBooking = ({ doctorId, date, slot, reason }) => {
  const e = [];
  if (!doctorId) e.push('doctorId is required');
  if (!date || !exports.isValidDate(date)) e.push('date must be in YYYY-MM-DD format');
  if (!slot || !TIME_RE.test(slot)) e.push('slot must be in HH:MM format');
  if (!reason || reason.trim().length < 5) e.push('Reason must be at least 5 characters');
  if (reason && reason.length > 300) e.push('Reason must be under 300 characters');
  return e;
};
exports.checkPasswordChange = ({ currentPassword, newPassword }) => {
  const e = [];
  if (!currentPassword) e.push('Current password is required');
  if (!newPassword || newPassword.length < 6) e.push('New password must be at least 6 characters');
  return e;
};
