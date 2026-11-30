// SERVICE LAYER: business rules yahan hain. Controller sirf request/response sambhalta hai.
const { Appointment, Doctor } = require('../models');
const { BadRequestError, NotFoundError, ConflictError } = require('../utils/errors');
const { todayStr } = require('../utils/validators');

const weekday = (dateStr) => new Date(dateStr + 'T00:00:00').getDay();
const nowHHMM = () => new Date().toTimeString().slice(0, 5);

// Kisi date par doctor ke slots: availability ke slots - booked slots
async function getSlots(doctor, date) {
  const slots = doctor.slotsForDay(weekday(date));
  const taken = await Appointment.find({ doctor: doctor._id, date, holdsSlot: true }).distinct('slot');
  const isToday = date === todayStr();
  return slots.map((time) => ({ time, booked: taken.includes(time), past: isToday && time <= nowHHMM() }));
}

async function book(patientId, { doctorId, date, slot, reason }) {
  const doctor = await Doctor.findById(doctorId);
  if (!doctor || !doctor.isActive) throw new NotFoundError('Doctor not found');
  if (date < todayStr()) throw new BadRequestError('Cannot book a past date');
  if (!doctor.slotsForDay(weekday(date)).includes(slot)) throw new BadRequestError('Doctor is not available at this time');
  if (date === todayStr() && slot <= nowHHMM()) throw new BadRequestError('This time has already passed');
  if (!(await Appointment.isSlotFree(doctor._id, date, slot))) throw new ConflictError('This slot is already booked. Please pick another.');
  // Agar do log ek saath yaha tak pahunch jayein, to unique partial index (DB level) doosre ko 409 de deta hai.
  return Appointment.create({ patient: patientId, doctor: doctor._id, date, slot, reason });
}

// Status badalne ke allowed rules (state machine)
const DOCTOR_NEXT = { pending: ['confirmed', 'rejected'], confirmed: ['completed', 'cancelled'] };
const PATIENT_NEXT = { pending: ['cancelled'], confirmed: ['cancelled'] };

async function changeStatus(appt, newStatus, actorRole, notes) {
  const rules = actorRole === 'doctor' ? DOCTOR_NEXT : PATIENT_NEXT;
  if (!(rules[appt.status] || []).includes(newStatus)) throw new BadRequestError(`Cannot change status from ${appt.status} to ${newStatus}`);
  appt.status = newStatus;
  if (notes !== undefined) appt.notes = notes;
  return appt.save();
}

module.exports = { getSlots, book, changeStatus, weekday };
