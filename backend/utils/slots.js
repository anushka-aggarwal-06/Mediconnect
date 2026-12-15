// SLOT GENERATION (pure functions, easy to unit test).
// A doctor defines recurring weekly rules: { day: 0-6, startTime: '09:00', endTime: '13:00' } plus slotMins and bufferMins.
// generateDaySlots turns ONE rule into bookable start times; rulesToAvailability merges all rules into the
// { day, slots[] } shape stored on the Doctor document.
const TIME_RE = /^([01]\d|2[0-3]):[0-5]\d$/;
const toMin = (hhmm) => { const [h, m] = hhmm.split(':').map(Number); return h * 60 + m; };
const toHHMM = (min) => `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;

function generateDaySlots({ startTime, endTime, slotMins = 30, bufferMins = 0 }) {
  if (!TIME_RE.test(startTime || '') || !TIME_RE.test(endTime || '')) throw new Error('startTime and endTime must be HH:MM');
  if (!Number.isInteger(slotMins) || slotMins < 5 || slotMins > 180) throw new Error('slotMins must be a whole number between 5 and 180');
  if (!Number.isInteger(bufferMins) || bufferMins < 0 || bufferMins > 60) throw new Error('bufferMins must be a whole number between 0 and 60');
  const start = toMin(startTime); const end = toMin(endTime);
  if (end <= start) throw new Error('endTime must be after startTime');
  const out = [];
  for (let t = start; t + slotMins <= end; t += slotMins + bufferMins) out.push(toHHMM(t));
  return out;
}

function rulesToAvailability(rules = [], { slotMins = 30, bufferMins = 0 } = {}) {
  const byDay = new Map();
  for (const r of rules) {
    if (!Number.isInteger(r.day) || r.day < 0 || r.day > 6) throw new Error('day must be 0-6');
    const set = byDay.get(r.day) || new Set();
    generateDaySlots({ startTime: r.startTime, endTime: r.endTime, slotMins, bufferMins }).forEach((s) => set.add(s));
    byDay.set(r.day, set);
  }
  return [...byDay.entries()].sort((a, b) => a[0] - b[0]).map(([day, set]) => ({ day, slots: [...set].sort() }));
}

module.exports = { TIME_RE, toMin, toHHMM, generateDaySlots, rulesToAvailability };
