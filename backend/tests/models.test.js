// UNIT TESTS: database ke bina chalte hain (Mongoose validation, virtuals, hooks, helpers). Run: npm test
process.env.NODE_ENV = 'test';
const test = require('node:test');
const assert = require('node:assert');
const mongoose = require('mongoose');
const { User, Doctor, Appointment, MedicalDocument } = require('../models');
const { errorHandler } = require('../middleware/errorHandler');
const sanitize = require('../middleware/sanitize');
const { parsePagination, buildMeta, escapeRegex } = require('../utils/pagination');
const { NotFoundError, ConflictError, ForbiddenError } = require('../utils/errors');

const messages = async (doc) => { try { await doc.validate(); return []; } catch (e) { return Object.values(e.errors).map((x) => x.message); } };
const oid = () => new mongoose.Types.ObjectId();

test('User schema: required fields, email, role, phone', async () => {
  assert.deepStrictEqual((await messages(new User({}))).sort(), ['Email is required', 'Name is required', 'Password is required']);
  assert.ok((await messages(new User({ name: 'Asha', email: 'not-an-email', password: 'secret1' }))).includes('Please enter a valid email'));
  assert.ok((await messages(new User({ name: 'Asha', email: 'a@b.co', password: 'secret1', role: 'wizard' }))).some((m) => m.includes('Role must be')));
  assert.ok((await messages(new User({ name: 'Asha', email: 'a@b.co', password: 'secret1', phone: '123' }))).includes('Phone must be 10 digits'));
  assert.deepStrictEqual(await messages(new User({ name: 'Asha Rao', email: 'A@B.co', password: 'secret1', phone: '9876543210' })), []);
});

test('User: virtual initials, lowercase email, toJSON hides password', () => {
  const u = new User({ name: 'Asha Rao', email: 'ASHA@Example.COM', password: 'secret1' });
  assert.strictEqual(u.initials, 'AR');
  assert.strictEqual(u.email, 'asha@example.com');
  const json = u.toJSON();
  assert.strictEqual(json.password, undefined);
  assert.strictEqual(json.__v, undefined);
});

test('Doctor schema: validation and pre-validate hook cleans availability', async () => {
  const bad = new Doctor({ user: oid(), specialization: '', fee: -5, hospital: '', experience: 99 });
  const msgs = await messages(bad);
  for (const m of ['Specialization is required', 'Fee cannot be negative', 'Hospital is required', 'Experience must be at most 60 years']) assert.ok(msgs.includes(m), m);
  assert.ok((await messages(new Doctor({ user: oid(), specialization: 'ENT', fee: 1, hospital: 'H', availability: [{ day: 9, slots: ['25:99'] }] }))).length >= 1);

  const d = new Doctor({ user: oid(), specialization: 'ENT', fee: 300, hospital: 'City', availability: [{ day: 3, slots: ['10:00', '09:00', '10:00'] }, { day: 1, slots: ['11:00'] }, { day: 3, slots: ['08:30'] }] });
  await d.validate();
  assert.deepStrictEqual(d.availability.map((a) => a.day), [1, 3]);               // sorted
  assert.deepStrictEqual(d.slotsForDay(3), ['08:30', '09:00', '10:00']);           // merged, deduped, sorted
  assert.deepStrictEqual(d.availableDays, [1, 3]);                                 // virtual
  assert.deepStrictEqual(d.slotsForDay(0), []);
});

test('Appointment schema: validation, holdsSlot hook, virtual, embedded prescription', async () => {
  const base = { patient: oid(), doctor: oid(), date: '2030-01-07', slot: '10:00', reason: 'Checkup visit' };
  assert.deepStrictEqual(await messages(new Appointment(base)), []);
  assert.ok((await messages(new Appointment({ ...base, reason: 'x', slot: '99:00', date: 'tomorrow' }))).length >= 3);

  const a = new Appointment(base); await a.validate(); assert.strictEqual(a.holdsSlot, true);
  a.status = 'cancelled'; await a.validate(); assert.strictEqual(a.holdsSlot, false);   // cancelled slot free
  a.status = 'rejected'; await a.validate(); assert.strictEqual(a.holdsSlot, false);
  a.status = 'completed'; await a.validate(); assert.strictEqual(a.holdsSlot, true);

  assert.strictEqual(new Appointment({ ...base, date: '2000-01-01' }).isUpcoming, false);
  assert.strictEqual(new Appointment({ ...base }).isUpcoming, true);

  const rx = new Appointment({ ...base, prescription: { diagnosis: 'Flu', medicines: [] } });
  let err; try { await rx.validate(); } catch (e) { err = e; }
  assert.ok(err, 'empty medicines list must fail');
  assert.ok(Object.values(err.errors).some((e) => /at least one medicine/.test(e.message)));
});

test('Appointment declares the unique partial compound index', () => {
  const idx = Appointment.schema.indexes().find(([fields]) => fields.doctor === 1 && fields.date === 1 && fields.slot === 1);
  assert.ok(idx, 'compound index exists');
  assert.strictEqual(idx[1].unique, true);
  assert.deepStrictEqual(idx[1].partialFilterExpression, { holdsSlot: true });
});

test('MedicalDocument: validation, virtuals', async () => {
  const d = new MedicalDocument({ patient: oid(), title: 'Blood report', originalName: 'r.pdf', filename: 'abc.pdf', mimeType: 'application/pdf', size: 2048 });
  assert.deepStrictEqual(await messages(d), []);
  assert.strictEqual(d.sizeLabel, '2 KB');
  assert.ok(d.filePath.endsWith('documents/abc.pdf') || d.filePath.endsWith('documents\\abc.pdf'));
  assert.ok((await messages(new MedicalDocument({}))).length >= 5);
});

test('errorHandler maps Mongoose, CastError, duplicate key and custom errors', async () => {
  const run = (err) => { const out = {}; errorHandler(err, {}, { status(c) { out.status = c; return this; }, json(b) { out.body = b; } }, () => {}); return out; };
  let vErr; try { await new User({}).validate(); } catch (e) { vErr = e; }
  const v = run(vErr); assert.strictEqual(v.status, 400); assert.ok(v.body.errors.includes('Name is required'));
  let cErr; try { await mongoose.model('User').findById('nope'); } catch (e) { cErr = e; }
  assert.strictEqual(run(cErr || Object.assign(new Error('x'), { name: 'CastError', path: '_id', value: 'nope' })).status, 400);
  assert.strictEqual(run(Object.assign(new Error('dup'), { code: 11000, keyPattern: { email: 1 } })).status, 409);
  assert.strictEqual(run(new NotFoundError('nope')).status, 404);
  assert.strictEqual(run(new ConflictError('x')).status, 409);
  assert.strictEqual(run(new ForbiddenError()).status, 403);
  const unknown = run(new Error('secret internals')); assert.strictEqual(unknown.status, 500); assert.ok(!JSON.stringify(unknown.body).includes('secret'));
});

test('sanitize strips tags and NoSQL operator keys but keeps passwords', () => {
  const req = { body: { name: '<b>Ravi</b>', email: { $gt: '' }, nested: { 'a.b': 1, ok: ' x ' }, password: ' <keep> ' }, query: { page: '1', $where: '1', 'a.b': 'x' } };
  sanitize(req, {}, () => {});
  assert.strictEqual(req.body.name, 'bRavi/b');   // < and > removed
  assert.deepStrictEqual(req.body.email, {});
  assert.deepStrictEqual(req.body.nested, { ok: 'x' });
  assert.strictEqual(req.body.password, ' <keep> ');
  assert.deepStrictEqual(Object.keys(req.query), ['page']);
});

test('pagination helpers', () => {
  assert.deepStrictEqual(parsePagination({ page: '3', limit: '5' }), { page: 3, limit: 5, skip: 10 });
  assert.deepStrictEqual(parsePagination({ page: '-4', limit: '9999' }), { page: 1, limit: 50, skip: 0 });
  assert.deepStrictEqual(buildMeta({ page: 2, limit: 10 }, 25), { page: 2, limit: 10, total: 25, pages: 3 });
  assert.strictEqual(buildMeta({ page: 1, limit: 10 }, 0).pages, 1);
  assert.strictEqual(escapeRegex('a.b*c'), 'a\\.b\\*c');
});
