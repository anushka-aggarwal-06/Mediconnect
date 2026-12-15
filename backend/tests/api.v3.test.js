// INTEGRATION TESTS for the v3 features (real MongoDB, database name must end with _test).
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/mediconnect_test npm run test:v3
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');

const URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/mediconnect_test';
const dbName = new URL(URI.replace('mongodb+srv://', 'mongodb://')).pathname.replace('/', '').split('?')[0];
if (!dbName.endsWith('_test')) throw new Error(`Refusing to run: database name "${dbName}" must end with "_test".`);

const { connectDB, disconnectDB } = require('../config/db');
const models = require('../models');
const { Appointment, Slot, AuditLog, Notification } = models;
const { seed } = require('../utils/seed');
const notifications = require('../services/notificationService');
const reminders = require('../services/reminderJob');
const app = require('../app');

let base, server;
const S = {};
const PW = 'Demo@123';
const monday = (weeks) => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7) + weeks * 7); return d.toLocaleDateString('en-CA'); };

async function call(method, url, body, token) {
  const res = await fetch(base + url, { method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) }, body: body ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, data: ct.includes('json') ? await res.json() : null, res };
}
const login = async (email) => (await call('POST', '/auth/login', { email, password: PW })).data.token;
const hold = (token, slot, date = S.date) => call('POST', '/appointments/hold', { doctorId: S.doc.id, date, slot, reason: 'Chest discomfort check' }, token);
async function pay(token, appt) {
  const order = (await call('POST', '/payments/order', { appointmentId: appt.id }, token)).data.order;
  const gw = (await call('POST', '/payments/mock/pay', { orderId: order.id }, token)).data;
  return call('POST', `/appointments/${appt.id}/confirm`, { orderId: gw.orderId, paymentId: gw.paymentId, signature: gw.signature }, token);
}

test.before(async () => {
  await connectDB(URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(models).map((m) => m.init()));
  await seed({ reset: true });
  notifications.start();
  await new Promise((r) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}/api`; r(); }); });
  S.date = monday(3);
  S.patient = await login('patient@mediconnect.demo'); S.p2 = await login('riya@mediconnect.demo');
  S.doctor = await login('dr.sharma@mediconnect.demo'); S.admin = await login('admin@mediconnect.demo');
  S.doc = (await call('GET', '/doctors?specialization=Cardiologist&sort=rating')).data.doctors[0];
});
test.after(async () => { await new Promise((r) => server.close(r)); await disconnectDB(); });

test('doctor list: new filters and next available slot', async () => {
  const r = await call('GET', '/doctors?city=Patiala&language=Punjabi&minRating=4.5');
  assert.strictEqual(r.status, 200);
  assert.ok(r.data.doctors.length >= 1 && r.data.doctors.every((d) => d.city === 'Patiala' && d.rating >= 4.5));
  assert.ok(r.data.doctors[0].nextAvailable, 'has a next available slot');
  const f = await call('GET', '/doctors/filters');
  assert.ok(f.data.cities.includes('Patiala') && f.data.languages.includes('Hindi'));
});

test('hold -> pay -> confirm: slot is booked, video room created, encrypted at rest', async () => {
  const h = await hold(S.patient, '09:00');
  assert.strictEqual(h.status, 201); assert.strictEqual(h.data.appointment.status, 'held');
  assert.ok((await Slot.findOne({ doctor: S.doc.id, time: '09:00', date: S.date })).status === 'held');
  const c = await pay(S.patient, h.data.appointment);
  assert.strictEqual(c.status, 200);
  assert.strictEqual(c.data.appointment.status, 'confirmed'); assert.strictEqual(c.data.appointment.paymentStatus, 'paid');
  assert.ok(c.data.appointment.roomId);
  S.appt = c.data.appointment;
  const raw = await Appointment.collection.findOne({ _id: new mongoose.Types.ObjectId(S.appt.id) });
  assert.match(raw.reason, /^enc:v1:/, 'reason is cipher text in MongoDB');
  assert.strictEqual(c.data.appointment.reason, 'Chest discomfort check', 'API returns the decrypted text');
});

test('double booking: the held/booked slot cannot be taken again; simultaneous requests -> one winner', async () => {
  assert.strictEqual((await hold(S.p2, '09:00')).status, 409);
  const [a, b] = await Promise.all([hold(S.patient, '09:30'), hold(S.p2, '09:30')]);
  assert.deepStrictEqual([a.status, b.status].sort(), [201, 409]);
  S.heldAppt = (a.status === 201 ? a : b).data.appointment; S.heldToken = a.status === 201 ? S.patient : S.p2;
});

test('forged payment signature is rejected; an expired hold is released', async () => {
  const order = (await call('POST', '/payments/order', { appointmentId: S.heldAppt.id }, S.heldToken)).data.order;
  const bad = await call('POST', `/appointments/${S.heldAppt.id}/confirm`, { orderId: order.id, paymentId: 'pay_fake', signature: 'abcd' }, S.heldToken);
  assert.strictEqual(bad.status, 400);
  await Appointment.updateOne({ _id: S.heldAppt.id }, { holdExpiresAt: new Date(Date.now() - 1000) });
  await Slot.updateOne({ doctor: S.doc.id, time: '09:30', date: S.date }, { holdExpiresAt: new Date(Date.now() - 1000) });
  const out = await reminders.runOnce();
  assert.ok(out.expired >= 1);
  assert.strictEqual((await Appointment.findById(S.heldAppt.id)).status, 'cancelled');
  assert.strictEqual((await hold(S.p2, '09:30')).status, 201, 'slot can be booked again');
});

test('reschedule moves the booking and frees the old slot; cancel refunds by policy', async () => {
  const r = await call('PATCH', `/appointments/${S.appt.id}/reschedule`, { date: S.date, slot: '10:00' }, S.patient);
  assert.strictEqual(r.status, 200); assert.strictEqual(r.data.appointment.slot, '10:00');
  assert.strictEqual((await Slot.findOne({ doctor: S.doc.id, time: '09:00', date: S.date })).status, 'open');
  const prev = await call('GET', `/appointments/${S.appt.id}/cancel-preview`, null, S.patient);
  assert.strictEqual(prev.data.quote.percent, 100);
  const c = await call('PATCH', `/appointments/${S.appt.id}/cancel`, {}, S.patient);
  assert.strictEqual(c.status, 200); assert.strictEqual(c.data.refund.refundAmount, S.doc.fee);
  assert.strictEqual((await Appointment.findById(S.appt.id)).paymentStatus, 'refunded');
});

test('prescription: signed, PDF download, public verification, tampering detected', async () => {
  const h = await hold(S.patient, '10:30'); const c = await pay(S.patient, h.data.appointment);
  const id = c.data.appointment.id;
  const rx = await call('POST', `/appointments/${id}/prescription`, { diagnosis: 'Hypertension', advice: 'Less salt', medicines: [{ name: 'Amlodipine 5mg', dosage: '1 daily', duration: '30 days' }] }, S.doctor);
  assert.strictEqual(rx.status, 201);
  const code = rx.data.appointment.prescription.code;
  assert.match(code, /^MC-[0-9A-F]{12}$/);
  const pdf = await fetch(`${base}/prescriptions/${id}/pdf`, { headers: { Authorization: `Bearer ${S.patient}` } });
  assert.strictEqual(pdf.status, 200); assert.match(pdf.headers.get('content-type'), /pdf/);
  assert.strictEqual((await fetch(`${base}/prescriptions/${id}/pdf`, { headers: { Authorization: `Bearer ${S.p2}` } })).status, 403);
  assert.strictEqual((await call('GET', `/prescriptions/verify/${code}`)).data.valid, true);
  await Appointment.collection.updateOne({ _id: new mongoose.Types.ObjectId(id) }, { $set: { 'prescription.signedBy': 'Dr. Fake' } });
  assert.strictEqual((await call('GET', `/prescriptions/verify/${code}`)).data.valid, false);
});

test('health records: own only; doctor sees a summary only for own patients; both audited', async () => {
  const me = await call('GET', '/records/me', null, S.patient);
  assert.strictEqual(me.data.record.allergies[0].name, 'Penicillin');
  const raw = await models.HealthRecord.collection.findOne({});
  assert.match(raw.allergies[0].name, /^enc:v1:/);
  assert.strictEqual((await call('GET', '/records/me', null, S.doctor)).status, 403);
  const pid = (await models.User.findOne({ email: 'patient@mediconnect.demo' })).id;
  assert.strictEqual((await call('GET', `/records/patient/${pid}`, null, S.doctor)).status, 200);
  const other = (await models.User.findOne({ email: 'arjun@mediconnect.demo' })).id;
  await Appointment.deleteMany({ patient: other });
  assert.strictEqual((await call('GET', `/records/patient/${other}`, null, S.doctor)).status, 403);
  assert.ok(await AuditLog.exists({ action: 'records.view' }) && await AuditLog.exists({ action: 'records.doctor.view' }));
});

test('audit log is admin only; notifications exist for booking events', async () => {
  assert.strictEqual((await call('GET', '/audit', null, S.patient)).status, 403);
  const a = await call('GET', '/audit?action=auth.login', null, S.admin);
  assert.ok(a.data.logs.length > 0);
  await new Promise((r) => setTimeout(r, 300));
  const n = await call('GET', '/notifications', null, S.patient);
  assert.ok(n.data.notifications.length > 0 && n.data.unread > 0);
  assert.strictEqual((await call('POST', '/notifications/read-all', {}, S.patient)).status, 200);
  assert.ok(await Notification.countDocuments() > 0);
});

test('video room token only for the two people of a confirmed video appointment', async () => {
  const h = await hold(S.patient, '11:00'); const c = await pay(S.patient, h.data.appointment);
  const id = c.data.appointment.id;
  const ok = await call('POST', `/consults/${id}/token`, {}, S.patient);
  assert.strictEqual(ok.status, 200); assert.ok(ok.data.token && ok.data.iceServers.length >= 1);
  assert.strictEqual((await call('POST', `/consults/${id}/token`, {}, S.doctor)).data.role, 'doctor');
  assert.strictEqual((await call('POST', `/consults/${id}/token`, {}, S.p2)).status, 403);
});

test('review updates the doctor rating once; schedule builder generates slots; earnings aggregate', async () => {
  const h = await hold(S.patient, '11:30'); const c = await pay(S.patient, h.data.appointment);
  await call('PATCH', `/appointments/${c.data.appointment.id}/status`, { status: 'completed' }, S.doctor);
  const r = await call('POST', `/appointments/${c.data.appointment.id}/review`, { stars: 5, comment: 'Great' }, S.patient);
  assert.strictEqual(r.status, 201);
  assert.strictEqual((await call('POST', `/appointments/${c.data.appointment.id}/review`, { stars: 4 }, S.patient)).status, 409);
  const sch = await call('PUT', '/doctors/me/schedule', { rules: [{ day: 1, startTime: '09:00', endTime: '10:00' }], slotMins: 20, bufferMins: 10, leaves: [] }, S.doctor);
  assert.strictEqual(sch.data.generatedSlots, 2);
  assert.strictEqual((await call('PUT', '/doctors/me/schedule', { rules: [{ day: 1, startTime: '11:00', endTime: '10:00' }], slotMins: 20 }, S.doctor)).status, 400);
  const e = await call('GET', '/doctors/me/earnings', null, S.doctor);
  assert.ok(e.data.totals.consultations >= 1);
});
