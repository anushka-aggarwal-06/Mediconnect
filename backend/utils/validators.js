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

// ---------- v3 validators ----------
exports.checkReschedule = ({ date, slot }) => {
  const e = [];
  if (!date || !exports.isValidDate(date)) e.push('date must be in YYYY-MM-DD format');
  if (!slot || !TIME_RE.test(slot)) e.push('slot must be in HH:MM format');
  return e;
};
exports.checkReview = ({ stars, comment }) => {
  const e = [];
  if (!Number.isInteger(Number(stars)) || Number(stars) < 1 || Number(stars) > 5) e.push('stars must be a whole number from 1 to 5');
  if (comment && String(comment).length > 300) e.push('Comment must be under 300 characters');
  return e;
};
exports.checkConfirm = ({ orderId, paymentId, signature }, fee) => {
  const e = [];
  if (fee > 0) { if (!orderId) e.push('orderId is required'); if (!paymentId) e.push('paymentId is required'); if (!signature) e.push('signature is required'); }
  return e;
};
// Availability builder: weekly rules + slot length + buffer + leave dates
exports.checkSchedule = ({ rules, slotMins, bufferMins, leaves, timezone }) => {
  const e = [];
  if (!Array.isArray(rules)) e.push('rules must be a list of { day, startTime, endTime }');
  else rules.forEach((r, i) => {
    if (!Number.isInteger(r.day) || r.day < 0 || r.day > 6) e.push(`rules[${i}].day must be 0-6`);
    if (!TIME_RE.test(r.startTime || '') || !TIME_RE.test(r.endTime || '')) e.push(`rules[${i}] times must be HH:MM`);
    else if (r.endTime <= r.startTime) e.push(`rules[${i}] end time must be after start time`);
  });
  if (!Number.isInteger(slotMins) || slotMins < 5 || slotMins > 180) e.push('slotMins must be a whole number between 5 and 180');
  if (bufferMins !== undefined && (!Number.isInteger(bufferMins) || bufferMins < 0 || bufferMins > 60)) e.push('bufferMins must be a whole number between 0 and 60');
  if (leaves !== undefined) {
    if (!Array.isArray(leaves)) e.push('leaves must be a list');
    else leaves.forEach((l, i) => { if (!exports.isValidDate(l.date)) e.push(`leaves[${i}].date must be YYYY-MM-DD`); });
  }
  if (timezone !== undefined && !require('./timezone').isValidTimeZone(timezone)) e.push('timezone must be a valid IANA name such as Asia/Kolkata');
  return e;
};
exports.checkHealthRecord = ({ allergies, conditions, history, bloodGroup }) => {
  const e = [];
  if (allergies !== undefined && !Array.isArray(allergies)) e.push('allergies must be a list');
  if (conditions !== undefined && !Array.isArray(conditions)) e.push('conditions must be a list');
  if (history !== undefined && String(history).length > 2000) e.push('History must be under 2000 characters');
  if (bloodGroup !== undefined && !['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].includes(bloodGroup)) e.push('Invalid blood group');
  return e;
};
