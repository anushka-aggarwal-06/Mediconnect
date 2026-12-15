// TIME-ZONE SAFE helpers (no library). Appointments are stored as UTC instants (startAt) and the doctor's
// IANA time zone (e.g. "Asia/Kolkata", "America/New_York") is used only to turn "date + HH:MM" into that instant.
// Intl.DateTimeFormat knows daylight-saving rules, so DST edge cases are handled by the platform.
const cache = new Map();
const fmt = (tz) => {
  if (!cache.has(tz)) {
    cache.set(tz, new Intl.DateTimeFormat('en-US', {
      timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit',
    }));
  }
  return cache.get(tz);
};

function isValidTimeZone(tz) {
  try { fmt(tz); return typeof tz === 'string' && tz.length > 0; } catch { return false; }
}

// Wall-clock parts of a UTC instant in a zone.
function partsInZone(utcMs, tz) {
  const o = {};
  for (const p of fmt(tz).formatToParts(new Date(utcMs))) o[p.type] = p.value;
  const hour = Number(o.hour) === 24 ? 0 : Number(o.hour);
  return { year: Number(o.year), month: Number(o.month), day: Number(o.day), hour, minute: Number(o.minute), second: Number(o.second) };
}

// Offset (zone time - UTC) in ms at a given instant.
function offsetMs(utcMs, tz) {
  const p = partsInZone(utcMs, tz);
  const asUtc = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return asUtc - Math.floor(utcMs / 1000) * 1000;
}

// "2026-03-09" + "10:30" in "Asia/Kolkata" -> UTC milliseconds.
//  - spring-forward gap (that wall time does not exist) -> returns null so the slot is skipped
//  - fall-back overlap (that wall time happens twice)    -> the FIRST occurrence is used
function zonedTimeToUtc(dateStr, hhmm, tz) {
  const dm = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr || '');
  const tm = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(hhmm || '');
  if (!dm || !tm || !isValidTimeZone(tz)) return null;
  const guess = Date.UTC(+dm[1], +dm[2] - 1, +dm[3], +tm[1], +tm[2]);
  const off1 = offsetMs(guess, tz);
  let utc = guess - off1;
  const off2 = offsetMs(utc, tz);
  if (off1 !== off2) {
    utc = guess - off2;
    if (offsetMs(utc, tz) !== off2) return null; // nonexistent local time
  }
  return utc;
}

// UTC instant -> { date: 'YYYY-MM-DD', time: 'HH:MM' } in the zone
function utcToZoned(utcMs, tz) {
  const p = partsInZone(utcMs, tz);
  const z = (n) => String(n).padStart(2, '0');
  return { date: `${p.year}-${z(p.month)}-${z(p.day)}`, time: `${z(p.hour)}:${z(p.minute)}` };
}

// Calendar helpers on plain "YYYY-MM-DD" strings (no time zone involved)
const addDays = (dateStr, n) => {
  const [y, m, d] = dateStr.split('-').map(Number);
  const t = new Date(Date.UTC(y, m - 1, d + n));
  return t.toISOString().slice(0, 10);
};
const weekdayOf = (dateStr) => { const [y, m, d] = dateStr.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d)).getUTCDay(); };

module.exports = { isValidTimeZone, zonedTimeToUtc, utcToZoned, offsetMs, addDays, weekdayOf };
