// Same slot-generation rule as backend/utils/slots.js, used for the LIVE PREVIEW in the availability builder.
const toMin = (t) => { const [h, m] = t.split(':').map(Number); return h * 60 + m; };
const toTime = (n) => `${String(Math.floor(n / 60)).padStart(2, '0')}:${String(n % 60).padStart(2, '0')}`;
export function generateSlots(startTime, endTime, slotMins, bufferMins = 0) {
  if (!startTime || !endTime || !slotMins || toMin(endTime) <= toMin(startTime)) return [];
  const out = [];
  for (let t = toMin(startTime); t + slotMins <= toMin(endTime); t += slotMins + bufferMins) out.push(toTime(t));
  return out;
}
export const TIMEZONES = ['Asia/Kolkata', 'Asia/Dubai', 'Asia/Singapore', 'Europe/London', 'Europe/Berlin', 'America/New_York', 'America/Los_Angeles', 'Australia/Sydney'];
