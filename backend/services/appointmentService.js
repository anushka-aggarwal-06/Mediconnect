// SERVICE LAYER: business rules live here. Controllers only handle request/response.
// Booking flow (PDF requirement):   HOLD slot (5 min)  ->  PAY  ->  CONFIRM (payment verified)  ->  VIDEO / PRESCRIPTION
// Extra flows: reschedule, cancellation with refund policy, auto-expiry of unpaid holds.
const crypto = require('crypto');
const mongoose = require('mongoose');
const env = require('../config/env');
const cache = require('../config/cache');
const bus = require('../events/eventBus');
const { Appointment, Doctor, Payment, Slot } = require('../models');
const { BadRequestError, NotFoundError, ConflictError, ForbiddenError } = require('../utils/errors');
const { zonedTimeToUtc, utcToZoned, weekdayOf } = require('../utils/timezone');
const { refundQuote } = require('../utils/cancellationPolicy');
const slots = require('./slotService');
const payments = require('./paymentService');

const weekday = weekdayOf;
const invalidateDoctors = () => cache.delByPrefix('doctors:');

// Slots for the booking page (kept as getSlots for the controller)
const getSlots = (doctor, date) => slots.listSlots(doctor, date);

// Rules shared by hold / book / reschedule
function assertBookable(doctor, date, time) {
  const today = utcToZoned(Date.now(), doctor.timezone).date;
  if (date < today) throw new BadRequestError('Cannot book a past date');
  if (doctor.isOnLeave(date)) throw new BadRequestError('Doctor is on leave on this date');
  if (!doctor.slotsForDay(weekday(date)).includes(time)) throw new BadRequestError('Doctor is not available at this time');
  const ms = zonedTimeToUtc(date, time, doctor.timezone);
  if (ms === null) throw new BadRequestError('That time does not exist on this date (daylight-saving change)');
  if (ms <= Date.now()) throw new BadRequestError('This time has already passed');
}

async function loadDoctor(doctorId) {
  const doctor = await Doctor.findById(doctorId);
  if (!doctor || !doctor.isActive) throw new NotFoundError('Doctor not found');
  return doctor;
}

// Create the appointment for an already CLAIMED slot. If it fails (e.g. unique index), the slot is released again.
async function createForSlot(slot, doc) {
  try {
    const appt = await Appointment.create({ ...doc, slotRef: slot._id });
    await slots.linkSlot(slot, appt);
    return appt;
  } catch (err) { await Slot.updateOne({ _id: slot._id }, { $set: { status: 'open', heldBy: null, holdExpiresAt: null, appointment: null } }); throw err; }
}

const baseDoc = (patientId, doctor, { date, slot, reason, mode }) => ({
  patient: patientId, doctor: doctor._id, date, slot, reason, mode: mode === 'in-person' ? 'in-person' : 'video',
  timezone: doctor.timezone, slotMins: doctor.slotMins || 30, fee: doctor.fee,
});

// ---------- 1) HOLD: reserve the slot for HOLD_MINUTES while the patient pays ----------
async function hold(patientId, input) {
  const doctor = await loadDoctor(input.doctorId);
  assertBookable(doctor, input.date, input.slot);
  await slots.expireHolds({ doctor: doctor._id });
  await slots.ensureSlots(doctor, input.date);
  if (!(await Appointment.isSlotFree(doctor._id, input.date, input.slot))) throw new ConflictError('This slot is already booked. Please pick another.');
  const holdExpiresAt = new Date(Date.now() + env.HOLD_MINUTES * 60000);
  const slot = await slots.claimSlot(doctor, input.date, input.slot, { status: 'held', userId: patientId, holdExpiresAt });
  return createForSlot(slot, { ...baseDoc(patientId, doctor, input), status: 'held', holdExpiresAt });
}

// ---------- legacy "pay at clinic" booking: pending until the doctor accepts ----------
async function book(patientId, input) {
  const doctor = await loadDoctor(input.doctorId);
  assertBookable(doctor, input.date, input.slot);
  await slots.expireHolds({ doctor: doctor._id });
  await slots.ensureSlots(doctor, input.date);
  if (!(await Appointment.isSlotFree(doctor._id, input.date, input.slot))) throw new ConflictError('This slot is already booked. Please pick another.');
  // two patients at the same instant: the atomic slot claim lets exactly one through, the unique index is the second safety net
  const slot = await slots.claimSlot(doctor, input.date, input.slot, { status: 'booked', userId: patientId });
  const appt = await createForSlot(slot, { ...baseDoc(patientId, doctor, input), status: 'pending' });
  bus.publish('appointment.booked', { appointmentId: appt.id });
  invalidateDoctors();
  return appt;
}

// ---------- transaction helper: real transaction on a replica set (Atlas), sequential steps on a standalone server ----------
let txOk;
async function supportsTransactions() {
  if (txOk !== undefined) return txOk;
  try { const h = await mongoose.connection.db.admin().command({ hello: 1 }); txOk = Boolean(h.setName || h.msg === 'isdbgrid'); } catch { txOk = false; }
  return txOk;
}
async function inTransaction(fn) {
  if (!(await supportsTransactions())) return fn(null);
  const session = await mongoose.startSession();
  try { let out; await session.withTransaction(async () => { out = await fn(session); }); return out; } finally { await session.endSession(); }
}

const newRoom = () => crypto.randomUUID();

// ---------- 2) CONFIRM: payment verified -> slot booked -> appointment confirmed ----------
async function confirmPaid(appt, { orderId, paymentId, signature } = {}) {
  if (appt.status === 'confirmed' && appt.paymentStatus === 'paid') return appt;            // idempotent (double click / retry)
  if (appt.fee <= 0) {                                                                       // free consultation: no payment step
    if (appt.status !== 'held') throw new BadRequestError('This booking can no longer be confirmed');
  } else {
    const payment = await Payment.findOne({ orderId, appointment: appt._id, patient: appt.patient });
    if (!payment) throw new NotFoundError('Payment order not found for this appointment');
    payments.assertSignature(payment, { paymentId, signature });                              // forged payments are rejected here
    if (appt.status !== 'held' && !(appt.status === 'cancelled' && appt.cancelledBy === 'system')) throw new BadRequestError('This booking can no longer be confirmed');
    if (appt.status !== 'held') {                                                              // hold expired while the patient was paying
      if (payment.status === 'paid') throw new BadRequestError('This payment was already processed');
      Object.assign(payment, { paymentId, signature, status: 'paid', paidAt: new Date() }); await payment.save();
      appt.payment = payment._id; appt.paymentStatus = 'paid'; await payments.refund(appt, payment.amount); await appt.save();
      throw new ConflictError('Your slot hold expired before the payment completed. The full amount has been refunded.');
    }
  }
  if (appt.holdExpiresAt && appt.holdExpiresAt < new Date()) { await slots.expireHolds({ _id: appt._id }); throw new ConflictError('Your slot hold has expired. Please choose the slot again.'); }

  await inTransaction(async (session) => {
    const o = session ? { session } : {};
    const fresh = await Appointment.findById(appt._id, null, o);
    const slotDoc = await Slot.findOneAndUpdate(
      { _id: fresh.slotRef, status: 'held', heldBy: fresh.patient },                         // compare-and-set: still OUR hold?
      { $set: { status: 'booked', holdExpiresAt: null } }, { new: true, ...o });
    if (!slotDoc) throw new ConflictError('Your slot hold expired. Please choose the slot again.');
    if (fresh.fee > 0) {
      const payment = await Payment.findOne({ orderId, appointment: fresh._id }, null, o);
      Object.assign(payment, { paymentId, signature, status: 'paid', paidAt: new Date() });
      await payment.save(o);
      fresh.payment = payment._id; fresh.paymentStatus = 'paid';
    }
    fresh.status = 'confirmed'; fresh.holdExpiresAt = undefined; fresh.roomId = fresh.mode === 'video' ? newRoom() : '';
    await fresh.save(o);
  });
  bus.publish('appointment.confirmed', { appointmentId: appt.id, paid: appt.fee > 0, by: 'system' });
  invalidateDoctors();
  return Appointment.findById(appt._id);
}

// ---------- cancel (patient / doctor / admin / system) with the refund policy ----------
async function cancel(appt, { by, reason = '' }) {
  const wasPaid = appt.paymentStatus === 'paid';
  appt.status = 'cancelled'; appt.cancelledBy = by; appt.cancelReason = reason;
  let quote = { percent: 0, refundAmount: 0, rule: '' };
  if (wasPaid) { quote = refundQuote({ startAt: appt.startAt, amount: appt.fee, cancelledBy: by }); await payments.refund(appt, quote.refundAmount); }
  await appt.save();
  await slots.releaseFor(appt);
  bus.publish('appointment.cancelled', { appointmentId: appt.id, by, refundAmount: appt.refundAmount });
  invalidateDoctors();
  return { appointment: appt, refund: quote };
}

// What would I get back if I cancelled now? (shown in the confirm dialog)
const cancelPreview = (appt, by = 'patient') => (appt.paymentStatus === 'paid'
  ? refundQuote({ startAt: appt.startAt, amount: appt.fee, cancelledBy: by })
  : { percent: 0, refundAmount: 0, rule: 'Nothing was paid for this booking' });

// ---------- state machine for status changes ----------
const DOCTOR_NEXT = { pending: ['confirmed', 'rejected'], confirmed: ['completed', 'cancelled'] };
const PATIENT_NEXT = { held: ['cancelled'], pending: ['cancelled'], confirmed: ['cancelled'] };

async function changeStatus(appt, newStatus, actorRole, notes) {
  const rules = actorRole === 'doctor' ? DOCTOR_NEXT : PATIENT_NEXT;
  if (!(rules[appt.status] || []).includes(newStatus)) throw new BadRequestError(`Cannot change status from ${appt.status} to ${newStatus}`);
  if (notes !== undefined) appt.notes = notes;
  if (newStatus === 'cancelled') return (await cancel(appt, { by: actorRole === 'doctor' ? 'doctor' : actorRole })).appointment;
  appt.status = newStatus;
  if (newStatus === 'confirmed' && appt.mode === 'video' && !appt.roomId) appt.roomId = newRoom();
  await appt.save();
  if (newStatus === 'rejected') await slots.releaseFor(appt);
  bus.publish(`appointment.${newStatus}`, { appointmentId: appt.id, by: actorRole });
  invalidateDoctors();
  return appt;
}

// ---------- reschedule: claim the new slot first, then move, then free the old one ----------
async function reschedule(appt, { date, slot }) {
  if (!['pending', 'confirmed'].includes(appt.status)) throw new BadRequestError('Only pending or confirmed appointments can be rescheduled');
  if (appt.rescheduleCount >= env.MAX_RESCHEDULES) throw new ForbiddenError(`You can reschedule at most ${env.MAX_RESCHEDULES} times. Please cancel and book again.`);
  if (appt.startAt && appt.startAt.getTime() - Date.now() < 2 * 3600000) throw new BadRequestError('Appointments cannot be rescheduled within 2 hours of the start time');
  if (date === appt.date && slot === appt.slot) throw new BadRequestError('Please choose a different date or time');
  const doctor = await loadDoctor(appt.doctor);
  assertBookable(doctor, date, slot);
  await slots.ensureSlots(doctor, date);
  if (!(await Appointment.isSlotFree(doctor._id, date, slot))) throw new ConflictError('That slot is already booked. Please pick another.');
  const newSlot = await slots.claimSlot(doctor, date, slot, { status: 'booked', userId: appt.patient });
  const old = { date: appt.date, slot: appt.slot, doctor: appt.doctor, startAt: appt.startAt, id: appt._id };
  try {
    appt.history.push({ date: old.date, slot: old.slot });
    appt.date = date; appt.slot = slot; appt.slotRef = newSlot._id;
    appt.rescheduleCount += 1; appt.reminders = { h24: false, h1: false };
    await appt.save();                                   // unique index = second safety net
  } catch (err) { await Slot.updateOne({ _id: newSlot._id }, { $set: { status: 'open', heldBy: null, holdExpiresAt: null, appointment: null } }); throw err; }
  await slots.linkSlot(newSlot, appt);
  await slots.releaseFor({ doctor: old.doctor, startAt: old.startAt, _id: old.id });
  bus.publish('appointment.rescheduled', { appointmentId: appt.id, from: { date: old.date, slot: old.slot } });
  invalidateDoctors();
  return appt;
}

module.exports = { getSlots, book, hold, confirmPaid, cancel, cancelPreview, changeStatus, reschedule, weekday, inTransaction };
