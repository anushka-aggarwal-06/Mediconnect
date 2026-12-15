// UNIT TESTS for the pure business logic (no database, no network). Run: npm test
process.env.NODE_ENV = 'test';
process.env.CACHE_IN_TEST = '1';
process.env.ENCRYPTION_KEY = 'a'.repeat(64);
process.env.PDF_SIGNING_SECRET = 'test-signing-secret';
const test = require('node:test');
const assert = require('node:assert');

const tz = require('../utils/timezone');
const { generateDaySlots, rulesToAvailability } = require('../utils/slots');
const { refundQuote } = require('../utils/cancellationPolicy');
const { encrypt, decrypt, isEncrypted } = require('../utils/crypto');
const signing = require('../utils/signing');
const cache = require('../config/cache');
const payments = require('../services/paymentMath');

// ---------- time zones & DST ----------
test('zonedTimeToUtc: India has no DST (UTC+5:30)', () => {
  assert.strictEqual(new Date(tz.zonedTimeToUtc('2026-06-15', '10:00', 'Asia/Kolkata')).toISOString(), '2026-06-15T04:30:00.000Z');
  assert.strictEqual(new Date(tz.zonedTimeToUtc('2026-12-15', '10:00', 'Asia/Kolkata')).toISOString(), '2026-12-15T04:30:00.000Z');
});
test('zonedTimeToUtc: New York summer vs winter offset (DST)', () => {
  assert.strictEqual(new Date(tz.zonedTimeToUtc('2026-07-01', '09:00', 'America/New_York')).toISOString(), '2026-07-01T13:00:00.000Z'); // EDT -4
  assert.strictEqual(new Date(tz.zonedTimeToUtc('2026-01-15', '09:00', 'America/New_York')).toISOString(), '2026-01-15T14:00:00.000Z'); // EST -5
});
test('DST spring-forward gap: 02:30 does not exist on 2026-03-08 in New York -> null (slot skipped)', () => {
  assert.strictEqual(tz.zonedTimeToUtc('2026-03-08', '02:30', 'America/New_York'), null);
  assert.ok(tz.zonedTimeToUtc('2026-03-08', '03:30', 'America/New_York') !== null);
});
test('DST fall-back overlap: 01:30 happens twice on 2026-11-01 -> the first one (EDT) is used', () => {
  assert.strictEqual(new Date(tz.zonedTimeToUtc('2026-11-01', '01:30', 'America/New_York')).toISOString(), '2026-11-01T05:30:00.000Z');
});
test('utcToZoned round trip, bad input and calendar helpers', () => {
  assert.deepStrictEqual(tz.utcToZoned(Date.parse('2026-06-15T04:30:00Z'), 'Asia/Kolkata'), { date: '2026-06-15', time: '10:00' });
  assert.strictEqual(tz.zonedTimeToUtc('15-06-2026', '10:00', 'Asia/Kolkata'), null);
  assert.strictEqual(tz.zonedTimeToUtc('2026-06-15', '10:00', 'Mars/Phobos'), null);
  assert.strictEqual(tz.isValidTimeZone('Asia/Kolkata'), true);
  assert.strictEqual(tz.isValidTimeZone('nope'), false);
  assert.strictEqual(tz.addDays('2026-12-31', 1), '2027-01-01');
  assert.strictEqual(tz.weekdayOf('2026-12-08'), 2); // Tuesday
});

// ---------- slot generation ----------
test('generateDaySlots: 09:00-11:00 every 30 min', () => {
  assert.deepStrictEqual(generateDaySlots({ startTime: '09:00', endTime: '11:00', slotMins: 30 }), ['09:00', '09:30', '10:00', '10:30']);
});
test('generateDaySlots: buffer time and a last slot that does not fit', () => {
  assert.deepStrictEqual(generateDaySlots({ startTime: '09:00', endTime: '10:30', slotMins: 20, bufferMins: 10 }), ['09:00', '09:30', '10:00']);
  assert.deepStrictEqual(generateDaySlots({ startTime: '09:00', endTime: '09:45', slotMins: 30 }), ['09:00']);
});
test('generateDaySlots: validation errors', () => {
  assert.throws(() => generateDaySlots({ startTime: '11:00', endTime: '09:00' }), /after/);
  assert.throws(() => generateDaySlots({ startTime: '9am', endTime: '10:00' }), /HH:MM/);
  assert.throws(() => generateDaySlots({ startTime: '09:00', endTime: '10:00', slotMins: 2 }), /slotMins/);
});
test('rulesToAvailability merges two rules of the same day (morning + evening) and removes duplicates', () => {
  const out = rulesToAvailability([
    { day: 1, startTime: '09:00', endTime: '10:00' }, { day: 1, startTime: '09:30', endTime: '11:00' }, { day: 3, startTime: '16:00', endTime: '17:00' },
  ], { slotMins: 30 });
  assert.deepStrictEqual(out, [{ day: 1, slots: ['09:00', '09:30', '10:00', '10:30'] }, { day: 3, slots: ['16:00', '16:30'] }]);
});

// ---------- cancellation policy ----------
test('refundQuote follows the 24h / 2h policy and doctor cancellations are always refunded', () => {
  const now = Date.parse('2026-12-08T10:00:00Z');
  const at = (h) => new Date(now + h * 3600000);
  assert.strictEqual(refundQuote({ startAt: at(48), amount: 800, now }).refundAmount, 800);
  assert.strictEqual(refundQuote({ startAt: at(24), amount: 800, now }).percent, 100);
  assert.strictEqual(refundQuote({ startAt: at(5), amount: 800, now }).refundAmount, 400);
  assert.strictEqual(refundQuote({ startAt: at(1), amount: 800, now }).refundAmount, 0);
  assert.strictEqual(refundQuote({ startAt: at(1), amount: 800, now, cancelledBy: 'doctor' }).refundAmount, 800);
});

// ---------- encryption ----------
test('AES-256-GCM: round trip, random IV, plain values pass through, tampering is detected', () => {
  const secret = 'Penicillin allergy';
  const a = encrypt(secret); const b = encrypt(secret);
  assert.ok(isEncrypted(a) && !a.includes('Penicillin'));
  assert.notStrictEqual(a, b, 'a new random IV is used every time');
  assert.strictEqual(decrypt(a), secret);
  assert.strictEqual(encrypt(a), a, 'never double-encrypt');
  assert.strictEqual(decrypt('legacy plain text'), 'legacy plain text');
  assert.strictEqual(encrypt(''), '');
  const parts = a.split(':'); parts[4] = Buffer.from('tampered').toString('base64');
  assert.match(decrypt(parts.join(':')), /unreadable/);
});

// ---------- prescription signature ----------
test('prescription signature: valid, and any change (dosage, diagnosis) invalidates it', () => {
  const p = { appointment: 'a1', doctor: 'Dr. Sharma', regNumber: 'PMC-123', patient: 'Riya', diagnosis: 'Viral fever', advice: 'Rest', signedAt: '2026-12-08T10:00:00Z', medicines: [{ name: 'Paracetamol', dosage: '500mg', duration: '3 days' }] };
  const sig = signing.sign(p);
  assert.ok(signing.verify(p, sig));
  assert.match(signing.codeFromSignature(sig), /^MC-[0-9A-F]{12}$/);
  assert.ok(!signing.verify({ ...p, medicines: [{ name: 'Paracetamol', dosage: '5000mg', duration: '3 days' }] }, sig));
  assert.ok(!signing.verify({ ...p, diagnosis: 'Something else' }, sig));
  assert.ok(!signing.verify(p, 'zz'));
});
test('TURN short-lived credentials follow the coturn REST scheme', () => {
  const c = signing.turnCredentials('user1', 'secret', 3600, 1_000_000_000);
  assert.strictEqual(c.username, `${1_000_000 + 3600}:user1`);
  assert.strictEqual(c.credential, require('crypto').createHmac('sha1', 'secret').update(c.username).digest('base64'));
});

// ---------- payments ----------
test('payment signature (Razorpay style HMAC of order|payment) verifies and rejects forgeries', () => {
  const sig = payments.expectedSignature('order_1', 'pay_1', 'sekret');
  assert.ok(payments.verifySignature('order_1', 'pay_1', sig, 'sekret'));
  assert.ok(!payments.verifySignature('order_1', 'pay_2', sig, 'sekret'));
  assert.ok(!payments.verifySignature('order_1', 'pay_1', 'deadbeef', 'sekret'));
  assert.deepStrictEqual(payments.split(1000, 10), { gross: 1000, platformFee: 100, doctorNet: 900 });
});

// ---------- cache ----------
test('cache-aside: second call is a hit, delByPrefix invalidates, TTL expires, incr counts', async () => {
  cache.reset();
  let calls = 0;
  const load = async () => { calls += 1; return { n: calls }; };
  assert.deepStrictEqual(await cache.wrap('doctors:list:1', 60, load), { n: 1 });
  assert.deepStrictEqual(await cache.wrap('doctors:list:1', 60, load), { n: 1 });
  assert.strictEqual(calls, 1);
  await cache.delByPrefix('doctors:');
  assert.deepStrictEqual(await cache.wrap('doctors:list:1', 60, load), { n: 2 });
  const info = await cache.info();
  assert.strictEqual(info.mode, 'memory');
  assert.ok(info.hits >= 1 && info.misses >= 2);
  await cache.wrap('short', 0.05, load); await new Promise((r) => setTimeout(r, 80));
  const before = calls; await cache.wrap('short', 0.05, load); assert.strictEqual(calls, before + 1, 'expired entry is reloaded');
  assert.strictEqual((await cache.incr('rl:test', 30)).count, 1);
  assert.strictEqual((await cache.incr('rl:test', 30)).count, 2);
});
