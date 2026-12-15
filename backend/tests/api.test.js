// INTEGRATION TESTS: asli MongoDB par chalte hain (Atlas ya local). Run: npm run test:db
// SAFETY: sirf "*_test" naam wale database par chalte hain, kyunki shuru me database saaf (reset) hota hai.
//   TEST_MONGODB_URI=mongodb://127.0.0.1:27017/mediconnect_test npm run test:db
process.env.NODE_ENV = 'test';
const fs = require('fs');
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');

const URI = process.env.TEST_MONGODB_URI || 'mongodb://127.0.0.1:27017/mediconnect_test';
const dbName = new URL(URI.replace('mongodb+srv://', 'mongodb://')).pathname.replace('/', '').split('?')[0];
if (!dbName.endsWith('_test')) throw new Error(`Refusing to run: database name "${dbName}" must end with "_test" (tests wipe the database).`);

const { connectDB, disconnectDB } = require('../config/db');
const models = require('../models');
const { User, Doctor, Appointment, MedicalDocument } = models;
const { seed } = require('../utils/seed');
const app = require('../app');

let base, server;
const S = {};   // shared state
const PW = 'Demo@123';
// Seed data me aane wale 9 din tak appointments hote hain, isliye tests door ki Monday par chalte hain (date-independent).
const nextMonday = (weeks = 0) => { const d = new Date(); d.setDate(d.getDate() + ((8 - d.getDay()) % 7 || 7) + weeks * 7); return d.toLocaleDateString('en-CA'); };

async function call(method, url, body, token) {
  const res = await fetch(base + url, { method, headers: { ...(body && { 'Content-Type': 'application/json' }), ...(token && { Authorization: `Bearer ${token}` }) }, body: body ? JSON.stringify(body) : undefined });
  const ct = res.headers.get('content-type') || '';
  return { status: res.status, data: ct.includes('json') ? await res.json() : null, res };
}
const login = async (email, password = PW) => (await call('POST', '/auth/login', { email, password })).data.token;
const upload = async (url, token, fields, file) => {
  const fd = new FormData();
  Object.entries(fields).forEach(([k, v]) => fd.append(k, v));
  if (file) fd.append(file.field, new Blob([file.data], { type: file.type }), file.name);
  const res = await fetch(base + url, { method: 'POST', headers: { Authorization: `Bearer ${token}` }, body: fd });
  return { status: res.status, data: await res.json() };
};

test.before(async () => {
  await connectDB(URI);
  await mongoose.connection.dropDatabase();
  await Promise.all(Object.values(models).map((m) => m.init()));
  S.seeded = await seed({ reset: true });
  await new Promise((r) => { server = app.listen(0, () => { base = `http://localhost:${server.address().port}/api`; r(); }); });
});
test.after(async () => { await new Promise((r) => server.close(r)); await disconnectDB(); });

test('seed created demo data', async () => {
  assert.strictEqual(S.seeded.doctors, 8);
  assert.strictEqual(await Doctor.countDocuments(), 8);
  assert.ok(await Appointment.countDocuments() >= 30, 'many appointments for reports');
  assert.strictEqual(await User.countDocuments({ role: 'admin' }), 1);
});

test('health check and indexes exist in MongoDB', async () => {
  assert.strictEqual((await call('GET', '/health')).status, 200);
  const idx = await Appointment.collection.indexes();
  const slotIdx = idx.find((i) => i.key.doctor === 1 && i.key.date === 1 && i.key.slot === 1);
  assert.ok(slotIdx && slotIdx.unique, 'unique compound index');
  assert.deepStrictEqual(slotIdx.partialFilterExpression, { holdsSlot: true });
  const dIdx = await Doctor.collection.indexes();
  assert.ok(dIdx.some((i) => i.key.specialization === 1 && i.key.fee === 1), 'compound index on doctors');
  assert.ok(dIdx.some((i) => i.key._fts === 'text'), 'text index on doctors');
});

test('register: validation, duplicate email (409), role ignored, password hashed in DB', async () => {
  const bad = await call('POST', '/auth/register', { name: 'A', email: 'nope', password: '1' });
  assert.strictEqual(bad.status, 400);
  const ok = await call('POST', '/auth/register', { name: 'Test Patient', email: 'Test@Example.com', password: 'secret1', phone: '9999999999', role: 'admin' });
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.data.user.role, 'patient');
  assert.strictEqual(ok.data.user.password, undefined);
  S.p2 = ok.data.token; S.p2id = ok.data.user.id;
  const dup = await call('POST', '/auth/register', { name: 'Test Patient', email: 'test@example.com', password: 'secret1' });
  assert.strictEqual(dup.status, 409);
  assert.match(dup.data.message, /already registered/);
  const stored = await User.findOne({ email: 'test@example.com' }).select('+password');
  assert.ok(stored.password.startsWith('$2'), 'bcrypt hash');
  assert.notStrictEqual(stored.password, 'secret1');
  const badPhone = await call('POST', '/auth/register', { name: 'Phone Bad', email: 'pb@example.com', password: 'secret1', phone: '12' });
  assert.ok(badPhone.data.errors.includes('Phone must be 10 digits'));
});

test('login: wrong password 401, NoSQL injection blocked, me endpoint, token rules', async () => {
  assert.strictEqual((await call('POST', '/auth/login', { email: 'patient@mediconnect.demo', password: 'wrong' })).status, 401);
  assert.strictEqual((await call('POST', '/auth/login', {})).status, 400);
  const inj = await call('POST', '/auth/login', { email: { $gt: '' }, password: { $gt: '' } });
  assert.ok([400, 401].includes(inj.status), `injection must not log in (got ${inj.status})`);
  S.patient = await login('patient@mediconnect.demo'); S.admin = await login('admin@mediconnect.demo');
  S.doctorToken = await login('dr.sharma@mediconnect.demo'); S.doctor2 = await login('dr.verma@mediconnect.demo');
  assert.strictEqual((await call('GET', '/auth/me')).status, 401);
  assert.strictEqual((await call('GET', '/auth/me', null, 'garbage')).status, 401);
  const me = await call('GET', '/auth/me', null, S.doctorToken);
  assert.strictEqual(me.data.user.role, 'doctor');
  assert.strictEqual(me.data.doctorProfile.specialization, 'Cardiologist');
  S.patientId = (await call('GET', '/auth/me', null, S.patient)).data.user.id;
});

test('profile update and password change', async () => {
  const bad = await call('PUT', '/auth/me', { name: 'X', phone: '12' }, S.p2);
  assert.strictEqual(bad.status, 400);
  assert.ok(bad.data.errors.includes('Name must be at least 2 characters'));
  const ok = await call('PUT', '/auth/me', { name: 'Test Patient Two', phone: '9000000001' }, S.p2);
  assert.strictEqual(ok.data.user.name, 'Test Patient Two');
  assert.strictEqual((await call('PATCH', '/auth/password', { currentPassword: 'nope', newPassword: 'newsecret1' }, S.p2)).status, 400);
  assert.strictEqual((await call('PATCH', '/auth/password', { currentPassword: 'secret1', newPassword: 'newsecret1' }, S.p2)).status, 200);
  assert.strictEqual((await call('POST', '/auth/login', { email: 'test@example.com', password: 'secret1' })).status, 401);
  assert.strictEqual((await call('POST', '/auth/login', { email: 'test@example.com', password: 'newsecret1' })).status, 200);
});

test('doctors: pagination, search, filter, sort, populate', async () => {
  const p1 = await call('GET', '/doctors?limit=3&page=1');
  assert.strictEqual(p1.data.doctors.length, 3);
  assert.deepStrictEqual(p1.data.pagination, { page: 1, limit: 3, total: 8, pages: 3 });
  assert.ok(p1.data.doctors[0].user.name, 'user populated');
  const p3 = await call('GET', '/doctors?limit=3&page=3');
  assert.strictEqual(p3.data.doctors.length, 2);
  const ids = new Set([...p1.data.doctors, ...p3.data.doctors, ...(await call('GET', '/doctors?limit=3&page=2')).data.doctors].map((d) => d.id));
  assert.strictEqual(ids.size, 8, 'pages do not overlap');
  assert.strictEqual((await call('GET', '/doctors?q=sharma')).data.doctors.length, 1);                  // naam (User collection) se search
  assert.strictEqual((await call('GET', '/doctors?q=derma')).data.doctors.length, 2);                   // specialization se
  assert.strictEqual((await call('GET', '/doctors?specialization=cardiologist')).data.pagination.total, 2);
  const cheap = (await call('GET', '/doctors?sort=fee_asc&limit=50')).data.doctors.map((d) => d.fee);
  assert.deepStrictEqual(cheap, [...cheap].sort((a, b) => a - b));
  const dear = (await call('GET', '/doctors?sort=fee_desc&limit=50')).data.doctors.map((d) => d.fee);
  assert.deepStrictEqual(dear, [...dear].sort((a, b) => b - a));
  const range = (await call('GET', '/doctors?minFee=600&maxFee=800&limit=50')).data.doctors;
  assert.ok(range.length >= 3 && range.every((d) => d.fee >= 600 && d.fee <= 800));
  const specs = (await call('GET', '/doctors/specializations')).data.specializations;
  assert.ok(specs.includes('Cardiologist') && specs.length === 6);
  S.cardio = (await call('GET', '/doctors?q=sharma')).data.doctors[0];
});

test('doctor detail: 200, invalid id 400 (CastError), unknown id 404', async () => {
  const ok = await call('GET', `/doctors/${S.cardio.id}`);
  assert.strictEqual(ok.status, 200); assert.strictEqual(ok.data.doctor.user.name, 'Dr. Aarav Sharma');
  assert.ok(ok.data.doctor.availableDays.includes(1));
  assert.strictEqual((await call('GET', '/doctors/not-an-id')).status, 400);
  assert.strictEqual((await call('GET', `/doctors/${new mongoose.Types.ObjectId()}`)).status, 404);
});

test('slots endpoint', async () => {
  const date = nextMonday(4);   // 4 hafte aage: seed ke future appointments (max +9 din) se takraav nahi
  S.date = date;
  const r = await call('GET', `/doctors/${S.cardio.id}/slots?date=${date}`);
  assert.strictEqual(r.data.slots.length, 9);
  assert.ok(r.data.slots.every((s) => s.booked === false));
  const sunday = new Date(date + 'T00:00:00'); sunday.setDate(sunday.getDate() - 1);
  assert.strictEqual((await call('GET', `/doctors/${S.cardio.id}/slots?date=${sunday.toLocaleDateString('en-CA')}`)).data.available, false);
  assert.strictEqual((await call('GET', `/doctors/${S.cardio.id}/slots`)).status, 400);
});

test('booking: auth, role, validation, rules, success (populated)', async () => {
  const body = { doctorId: S.cardio.id, date: S.date, slot: '10:00', reason: 'Chest discomfort and BP check' };
  assert.strictEqual((await call('POST', '/appointments', body)).status, 401);
  assert.strictEqual((await call('POST', '/appointments', body, S.doctorToken)).status, 403);
  const inv = await call('POST', '/appointments', { ...body, reason: 'x', slot: 'abc' }, S.patient);
  assert.strictEqual(inv.status, 400); assert.ok(inv.data.errors.length >= 2);
  assert.strictEqual((await call('POST', '/appointments', { ...body, date: '2020-01-06' }, S.patient)).status, 400);       // past
  assert.strictEqual((await call('POST', '/appointments', { ...body, slot: '03:00' }, S.patient)).status, 400);            // not in availability
  assert.strictEqual((await call('POST', '/appointments', { ...body, doctorId: 'zzz' }, S.patient)).status, 400);
  const ok = await call('POST', '/appointments', body, S.patient);
  assert.strictEqual(ok.status, 201);
  assert.strictEqual(ok.data.appointment.status, 'pending');
  assert.strictEqual(ok.data.appointment.doctor.user.name, 'Dr. Aarav Sharma');     // nested populate
  assert.strictEqual(ok.data.appointment.patient.email, 'patient@mediconnect.demo');
  S.appt = ok.data.appointment;
  const slots = (await call('GET', `/doctors/${S.cardio.id}/slots?date=${S.date}`)).data.slots;
  assert.strictEqual(slots.find((s) => s.time === '10:00').booked, true);
});

test('duplicate booking blocked (409) and race of 2 simultaneous requests gives one 201 and one 409', async () => {
  const same = { doctorId: S.cardio.id, date: S.date, slot: '10:00', reason: 'Trying the same slot' };
  const dup = await call('POST', '/appointments', same, S.p2);
  assert.strictEqual(dup.status, 409);
  const race = { ...same, slot: '10:30' };
  const results = await Promise.all([call('POST', '/appointments', race, S.patient), call('POST', '/appointments', race, S.p2)]);
  assert.deepStrictEqual(results.map((r) => r.status).sort(), [201, 409]);
  assert.strictEqual(await Appointment.countDocuments({ doctor: S.cardio.id, date: S.date, slot: '10:30', holdsSlot: true }), 1);
  S.raceWinner = results.find((r) => r.status === 201).data.appointment;
});

test('database unique index rejects a duplicate even when the app-level check is bypassed', async () => {
  await assert.rejects(Appointment.create({ patient: S.patientId, doctor: S.cardio.id, date: S.date, slot: '10:00', reason: 'Direct DB insert' }), (e) => e.statusCode === 409);
});

test('patient: my appointments (pagination, status filter), cancel rules, slot freed', async () => {
  const mine = await call('GET', '/appointments/my?limit=2&page=1', null, S.patient);
  assert.ok(mine.data.pagination.total >= 2); assert.strictEqual(mine.data.appointments.length, 2);
  const cancelled = await call('GET', '/appointments/my?status=cancelled&limit=50', null, S.patient);
  assert.ok(cancelled.data.appointments.every((a) => a.status === 'cancelled'));
  assert.strictEqual((await call('PATCH', `/appointments/${S.appt.id}/cancel`, null, S.p2)).status, 403);
  const c = await call('PATCH', `/appointments/${S.appt.id}/cancel`, null, S.patient);
  assert.strictEqual(c.data.appointment.status, 'cancelled');
  assert.strictEqual((await call('PATCH', `/appointments/${S.appt.id}/cancel`, null, S.patient)).status, 400);
  const again = await call('POST', '/appointments', { doctorId: S.cardio.id, date: S.date, slot: '10:00', reason: 'Rebooking the freed slot' }, S.p2);
  assert.strictEqual(again.status, 201);                                            // partial index allows reuse of cancelled slot
  S.appt2 = again.data.appointment;
});

test('doctor: list, status transitions, ownership, notes', async () => {
  assert.strictEqual((await call('GET', '/appointments/doctor', null, S.patient)).status, 403);
  const list = await call('GET', '/appointments/doctor?status=pending&limit=50', null, S.doctorToken);
  assert.ok(list.data.appointments.length >= 2 && list.data.appointments.every((a) => a.patient.name));
  assert.strictEqual((await call('PATCH', `/appointments/${S.appt2.id}/status`, { status: 'confirmed' }, S.doctor2)).status, 403);
  assert.strictEqual((await call('PATCH', `/appointments/${S.appt2.id}/status`, { status: 'completed' }, S.doctorToken)).status, 400);
  const ok = await call('PATCH', `/appointments/${S.appt2.id}/status`, { status: 'confirmed', notes: 'Please bring old reports' }, S.doctorToken);
  assert.strictEqual(ok.data.appointment.status, 'confirmed'); assert.strictEqual(ok.data.appointment.notes, 'Please bring old reports');
  const rej = await call('PATCH', `/appointments/${S.raceWinner.id}/status`, { status: 'rejected' }, S.doctorToken);
  assert.strictEqual(rej.data.appointment.status, 'rejected');
  assert.strictEqual((await call('PATCH', `/appointments/${S.raceWinner.id}/status`, { status: 'confirmed' }, S.doctorToken)).status, 400);
});

test('appointment detail access: owner patient, owner doctor, admin yes; others 403', async () => {
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.p2)).status, 200);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.doctorToken)).status, 200);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.admin)).status, 200);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.patient)).status, 403);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.doctor2)).status, 403);
});

test('prescription: needs confirmed appointment, validation, embedded document', async () => {
  const pend = await call('POST', '/appointments', { doctorId: S.cardio.id, date: S.date, slot: '11:00', reason: 'Another visit pending' }, S.patient);
  const rx = { diagnosis: 'Mild hypertension', medicines: [{ name: 'Amlodipine 5mg', dosage: '1 tablet daily', duration: '30 days' }], advice: 'Reduce salt' };
  assert.strictEqual((await call('POST', `/appointments/${pend.data.appointment.id}/prescription`, rx, S.doctorToken)).status, 400);
  const bad = await call('POST', `/appointments/${S.appt2.id}/prescription`, { diagnosis: 'Flu', medicines: [] }, S.doctorToken);
  assert.strictEqual(bad.status, 400); assert.ok(bad.data.errors.some((m) => /at least one medicine/.test(m)));
  assert.strictEqual((await call('POST', `/appointments/${S.appt2.id}/prescription`, rx, S.p2)).status, 403);
  assert.strictEqual((await call('POST', `/appointments/${S.appt2.id}/prescription`, rx, S.doctor2)).status, 403);
  const ok = await call('POST', `/appointments/${S.appt2.id}/prescription`, rx, S.doctorToken);
  assert.strictEqual(ok.status, 201);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}`, null, S.p2)).data.appointment.prescription.medicines[0].name, 'Amlodipine 5mg');
});

test('documents: upload (multipart), type and size limits, authorized download, delete removes the file', async () => {
  const pdf = { field: 'file', data: '%PDF-1.4 test report', type: 'application/pdf', name: 'blood-report.pdf' };
  assert.strictEqual((await upload('/documents', S.doctorToken, { title: 'x' }, pdf)).status, 403);                   // doctor cannot upload
  assert.strictEqual((await upload('/documents', S.p2, { title: 'No file' }, null)).status, 400);
  assert.strictEqual((await upload('/documents', S.p2, { title: 'Bad type' }, { ...pdf, type: 'text/plain', name: 'a.txt' })).status, 400);
  const big = { ...pdf, data: Buffer.alloc(6 * 1024 * 1024, 1) };
  const tooBig = await upload('/documents', S.p2, { title: 'Huge' }, big);
  assert.strictEqual(tooBig.status, 400); assert.match(tooBig.data.message, /too large/i);
  assert.strictEqual((await upload('/documents', S.p2, { title: 'Other persons appt', appointment: S.raceWinner.id }, pdf)).status, 400);
  const before = fs.readdirSync(require('../config/env').UPLOAD_DIR + '/documents').filter((f) => f !== '.gitkeep').length;
  const bad = await upload('/documents', S.p2, { title: 'A' }, pdf);                                                    // title too short -> validation fail
  assert.strictEqual(bad.status, 400);
  assert.strictEqual(fs.readdirSync(require('../config/env').UPLOAD_DIR + '/documents').filter((f) => f !== '.gitkeep').length, before, 'rejected upload leaves no file');

  const ok = await upload('/documents', S.p2, { title: 'Blood report', appointment: S.appt2.id }, pdf);
  assert.strictEqual(ok.status, 201); assert.strictEqual(ok.data.document.originalName, 'blood-report.pdf');
  assert.strictEqual(ok.data.document.filename, undefined, 'server file name not exposed');
  S.docId = ok.data.document.id;
  const mine = await call('GET', '/documents/my', null, S.p2);
  assert.strictEqual(mine.data.documents.length, 1); assert.strictEqual(mine.data.documents[0].appointment.slot, '10:00');

  const dl = (token) => fetch(`${base}/documents/${S.docId}/download`, { headers: { Authorization: `Bearer ${token}` } });
  const own = await dl(S.p2); assert.strictEqual(own.status, 200); assert.match(await own.text(), /%PDF-1.4 test report/);
  assert.strictEqual((await dl(S.doctorToken)).status, 200);               // appointment ka doctor
  assert.strictEqual((await dl(S.admin)).status, 200);
  assert.strictEqual((await dl(S.doctor2)).status, 403);
  assert.strictEqual((await dl(S.patient)).status, 403);
  assert.strictEqual((await fetch(`${base}/documents/${S.docId}/download`)).status, 401);
  assert.strictEqual((await call('GET', `/appointments/${S.appt2.id}/documents`, null, S.doctorToken)).data.documents.length, 1);

  const doc = await MedicalDocument.findById(S.docId);
  assert.ok(fs.existsSync(doc.filePath));
  assert.strictEqual((await call('DELETE', `/documents/${S.docId}`, null, S.patient)).status, 403);
  assert.strictEqual((await call('DELETE', `/documents/${S.docId}`, null, S.p2)).status, 200);
  assert.ok(!fs.existsSync(doc.filePath), 'pre(deleteOne) hook removed the file from disk');
  assert.strictEqual(await MedicalDocument.countDocuments(), 0);
});

test('avatar upload (images only) and static serving', async () => {
  const png = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==', 'base64');
  assert.strictEqual((await upload('/auth/me/avatar', S.p2, {}, { field: 'avatar', data: 'hi', type: 'text/plain', name: 'a.txt' })).status, 400);
  const ok = await upload('/auth/me/avatar', S.p2, {}, { field: 'avatar', data: png, type: 'image/png', name: 'me.png' });
  assert.strictEqual(ok.status, 200); assert.match(ok.data.user.avatar, /^\/uploads\/avatars\/.+\.png$/);
  const img = await fetch(base.replace('/api', '') + ok.data.user.avatar); assert.strictEqual(img.status, 200);
  fs.unlinkSync(require('../config/env').UPLOAD_DIR + ok.data.user.avatar.replace('/uploads', ''));
});

test('doctor profile and availability management', async () => {
  assert.strictEqual((await call('GET', '/doctors/me/profile', null, S.patient)).status, 403);
  const prof = await call('PUT', '/doctors/me/profile', { fee: 850, bio: 'Updated bio', experience: 16 }, S.doctorToken);
  assert.strictEqual(prof.data.doctor.fee, 850);
  assert.strictEqual((await call('PUT', '/doctors/me/profile', { fee: -1 }, S.doctorToken)).status, 400);
  const av = await call('PUT', '/doctors/me/availability', { availability: [{ day: 2, slots: ['15:00', '14:00', '14:00'] }, { day: 1, slots: ['09:00'] }] }, S.doctorToken);
  assert.deepStrictEqual(av.data.doctor.availability, [{ day: 1, slots: ['09:00'] }, { day: 2, slots: ['14:00', '15:00'] }]);
  assert.strictEqual((await call('PUT', '/doctors/me/availability', { availability: [{ day: 1, slots: ['9am'] }] }, S.doctorToken)).status, 400);
  assert.strictEqual((await call('PUT', '/doctors/me/availability', { availability: 'x' }, S.doctorToken)).status, 400);
  assert.strictEqual((await call('GET', `/doctors/${S.cardio.id}/slots?date=${S.date}`)).data.slots.filter((s) => !s.booked).length, 1);           // Monday now has 1 slot
  await call('PUT', '/doctors/me/availability', { availability: [1, 2, 3, 4, 5, 6].map((day) => ({ day, slots: ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00'] })) }, S.doctorToken);
});

test('admin: doctor CRUD, no orphan user on failure, delete protection', async () => {
  const nd = { name: 'Dr. Test Kumar', email: 'dr.kumar@example.com', password: 'secret1', specialization: 'ENT', experience: 5, fee: 400, hospital: 'Test Clinic' };
  assert.strictEqual((await call('POST', '/doctors', nd, S.patient)).status, 403);
  assert.strictEqual((await call('POST', '/doctors', nd)).status, 401);
  const usersBefore = await User.countDocuments();
  const invalid = await call('POST', '/doctors', { ...nd, fee: -5, hospital: '' }, S.admin);
  assert.strictEqual(invalid.status, 400);
  assert.strictEqual(await User.countDocuments(), usersBefore, 'no orphan user created');
  const created = await call('POST', '/doctors', nd, S.admin);
  assert.strictEqual(created.status, 201); assert.strictEqual(created.data.doctor.user.name, 'Dr. Test Kumar');
  assert.strictEqual(created.data.doctor.availability.length, 6);
  const id = created.data.doctor.id;
  assert.strictEqual((await call('POST', '/doctors', nd, S.admin)).status, 409);
  const newTok = await login('dr.kumar@example.com', 'secret1'); assert.ok(newTok);
  const upd = await call('PUT', `/doctors/${id}`, { fee: 450, name: 'Dr. T. Kumar', isActive: true }, S.admin);
  assert.strictEqual(upd.data.doctor.fee, 450); assert.strictEqual(upd.data.doctor.user.name, 'Dr. T. Kumar');
  assert.strictEqual((await call('PUT', `/doctors/${id}`, { fee: 'free' }, S.admin)).status, 400);
  assert.strictEqual((await call('DELETE', `/doctors/${id}`, null, S.doctorToken)).status, 403);
  assert.strictEqual((await call('DELETE', `/doctors/${S.cardio.id}`, null, S.admin)).status, 409);     // appointment history
  assert.strictEqual((await call('DELETE', `/doctors/${id}`, null, S.admin)).status, 200);
  assert.strictEqual((await call('GET', `/doctors/${id}`)).status, 404);
  assert.strictEqual((await call('POST', '/auth/login', { email: 'dr.kumar@example.com', password: 'secret1' })).status, 401);
  // deactivate: public list se gayab, admin list me dikhta rehta hai
  await call('PUT', `/doctors/${S.cardio.id}`, { isActive: false }, S.admin);
  assert.strictEqual((await call('GET', '/doctors?limit=50')).data.pagination.total, 7);
  assert.strictEqual((await call('GET', '/doctors/admin/all?limit=30', null, S.admin)).data.pagination.total, 8);
  assert.strictEqual((await call('GET', '/doctors/admin/all', null, S.patient)).status, 403);
  await call('PUT', `/doctors/${S.cardio.id}`, { isActive: true }, S.admin);
});

test('admin: users list/filter, role rules, deactivate blocks login, delete rules', async () => {
  assert.strictEqual((await call('GET', '/users', null, S.patient)).status, 403);
  const all = await call('GET', '/users?limit=5&page=1', null, S.admin);
  assert.strictEqual(all.data.users.length, 5); assert.ok(all.data.pagination.total >= 14);
  assert.ok((await call('GET', '/users?role=doctor&limit=50', null, S.admin)).data.users.every((u) => u.role === 'doctor'));
  assert.strictEqual((await call('GET', '/users?q=riya&role=patient', null, S.admin)).data.users.length, 1);
  const adminId = (await call('GET', '/auth/me', null, S.admin)).data.user.id;
  assert.strictEqual((await call('PATCH', `/users/${adminId}`, { role: 'patient' }, S.admin)).status, 400);       // khud ka role nahi
  const riya = (await call('GET', '/users?q=riya&role=patient', null, S.admin)).data.users[0];
  assert.strictEqual((await call('PATCH', `/users/${riya.id}`, { role: 'doctor' }, S.admin)).status, 400);
  assert.strictEqual((await call('PATCH', `/users/${riya.id}`, { role: 'superuser' }, S.admin)).status, 400);
  assert.strictEqual((await call('PATCH', `/users/${riya.id}`, { isActive: false }, S.admin)).data.user.isActive, false);
  assert.strictEqual((await call('POST', '/auth/login', { email: 'riya@mediconnect.demo', password: PW })).status, 403);
  await call('PATCH', `/users/${riya.id}`, { isActive: true }, S.admin);
  assert.strictEqual((await call('DELETE', `/users/${S.p2id}`, null, S.admin)).status, 409);                     // appt history
  const fresh = await call('POST', '/auth/register', { name: 'Delete Me', email: 'deleteme@example.com', password: 'secret1' });
  assert.strictEqual((await call('DELETE', `/users/${fresh.data.user.id}`, null, S.admin)).status, 200);
});

test('admin all-appointments list with filters', async () => {
  assert.strictEqual((await call('GET', '/appointments', null, S.patient)).status, 403);
  const r = await call('GET', '/appointments?status=completed&limit=5', null, S.admin);
  assert.strictEqual(r.data.appointments.length, 5);
  assert.ok(r.data.appointments.every((a) => a.status === 'completed' && a.doctor.user.name && a.patient.name));
  assert.ok(r.data.pagination.total >= 10);
});

test('reports (aggregation): summary, by doctor, monthly', async () => {
  assert.strictEqual((await call('GET', '/reports/summary', null, S.doctorToken)).status, 403);
  assert.strictEqual((await call('GET', '/reports/summary')).status, 401);
  const sum = (await call('GET', '/reports/summary', null, S.admin)).data;
  const statusTotal = Object.values(sum.appointments.byStatus).reduce((a, b) => a + b, 0);
  assert.strictEqual(statusTotal, sum.appointments.total);
  assert.strictEqual(sum.appointments.total, await Appointment.countDocuments());
  assert.strictEqual(sum.users.doctor, 8); assert.strictEqual(sum.users.admin, 1);
  const byDoc = (await call('GET', '/reports/by-doctor', null, S.admin)).data.rows;
  assert.ok(byDoc.length >= 5);
  assert.deepStrictEqual(byDoc.map((r) => r.total), byDoc.map((r) => r.total).sort((a, b) => b - a));
  assert.ok(byDoc.every((r) => r.name && r.specialization && r.revenue >= 0 && r.completed <= r.total));
  const sharma = byDoc.find((r) => r.name === 'Dr. Aarav Sharma');
  assert.strictEqual(sharma.total, await Appointment.countDocuments({ doctor: S.cardio.id }));
  assert.strictEqual(sharma.revenue, sharma.completed * 850);                                    // fee 850 (updated above)
  const monthly = (await call('GET', '/reports/monthly', null, S.admin)).data.rows;
  assert.ok(monthly.length >= 2 && monthly.every((m) => /^\d{4}-\d{2}$/.test(m.month)));
  assert.strictEqual(monthly.reduce((n, m) => n + m.total, 0), sum.appointments.total);
});

test('sanitization, bad JSON, unknown route, error format', async () => {
  const r = await call('POST', '/auth/register', { name: '<script>alert(1)</script>Ravi', email: 'ravi@example.com', password: 'secret1' });
  assert.ok(!r.data.user.name.includes('<'));
  const bad = await fetch(base + '/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{bad' });
  assert.strictEqual(bad.status, 400);
  const nf = await call('GET', '/nothing-here'); assert.strictEqual(nf.status, 404); assert.strictEqual(nf.data.success, false);
  const noToken = await call('GET', '/documents/my'); assert.strictEqual(noToken.status, 401);
});
