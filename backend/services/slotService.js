// SLOT SERVICE: turns a doctor's recurring weekly availability into real Slot documents (time-zone safe),
// and performs the ATOMIC claim/release that prevents double booking.
const { Slot, Appointment } = require('../models');
const { BadRequestError, ConflictError } = require('../utils/errors');
const { zonedTimeToUtc, utcToZoned, addDays, weekdayOf } = require('../utils/timezone');

const FREE = { status: 'open', heldBy: null, holdExpiresAt: null, appointment: null };

// Wall-clock times a doctor offers on a date (weekly rule minus leave days)
const timesFor = (doctor, date) => (doctor.isOnLeave(date) ? [] : doctor.slotsForDay(weekdayOf(date)));

// Create the missing Slot documents for ONE date (idempotent: the unique {doctor,startAt} index + upsert make it safe to run concurrently)
async function ensureSlots(doctor, date) {
  const onLeave = doctor.isOnLeave(date);
  const wanted = [];
  const ops = [];
  for (const time of timesFor(doctor, date)) {
    const ms = zonedTimeToUtc(date, time, doctor.timezone);
    if (ms === null) continue;                                      // DST gap: that wall-clock time does not exist
    const startAt = new Date(ms);
    wanted.push(startAt);
    ops.push({ updateOne: { filter: { doctor: doctor._id, startAt }, update: { $setOnInsert: { doctor: doctor._id, startAt, endAt: new Date(ms + (doctor.slotMins || 30) * 60000), date, time, status: 'open', blockReason: '' } }, upsert: true } });
  }
  if (ops.length) {
    try { await Slot.bulkWrite(ops, { ordered: false }); }
    catch (e) { const dupOnly = (e.writeErrors || []).length > 0 && e.writeErrors.every((w) => (w.err ? w.err.code : w.code) === 11000); if (!dupOnly) throw e; }
  }
  // doctor changed the schedule / added leave: block open slots that are no longer offered, re-open ones that are offered again
  await Slot.updateMany({ doctor: doctor._id, date, status: 'open', startAt: { $nin: wanted } }, { $set: { status: 'blocked', blockReason: onLeave ? 'leave' : 'unavailable' } });
  if (wanted.length) await Slot.updateMany({ doctor: doctor._id, date, status: 'blocked', blockReason: { $in: ['leave', 'unavailable'] }, startAt: { $in: wanted } }, { $set: { status: 'open', blockReason: '' } });
}

// Release expired holds (appointment still 'held' after HOLD_MINUTES) and slots that were claimed but never linked to an appointment.
async function expireHolds(extraFilter = {}) {
  const now = new Date();
  const stale = await Appointment.find({ status: 'held', holdExpiresAt: { $lt: now }, ...extraFilter }).select('_id');
  if (stale.length) {
    const ids = stale.map((a) => a._id);
    await Appointment.updateMany({ _id: { $in: ids }, status: 'held' }, { $set: { status: 'cancelled', holdsSlot: false, cancelledBy: 'system', cancelReason: 'Payment was not completed in time' } });
    await Slot.updateMany({ appointment: { $in: ids }, status: 'held' }, { $set: FREE });
  }
  await Slot.updateMany({ status: 'held', holdExpiresAt: { $lt: now } }, { $set: FREE });
  await Slot.updateMany({ status: 'booked', appointment: null, updatedAt: { $lt: new Date(now.getTime() - 2 * 60000) } }, { $set: FREE }); // crash safety net
  return stale.length;
}

// ATOMIC CLAIM (compare-and-set): the filter contains { status: 'open' }, so only ONE of many simultaneous callers can match.
async function claimSlot(doctor, date, time, { status, userId, holdExpiresAt = null }) {
  const ms = zonedTimeToUtc(date, time, doctor.timezone);
  if (ms === null) throw new BadRequestError('That time does not exist on this date (daylight-saving change)');
  const startAt = new Date(ms);
  const claim = () => Slot.findOneAndUpdate({ doctor: doctor._id, startAt, status: 'open' }, { $set: { status, heldBy: userId, holdExpiresAt } }, { new: true });
  let slot = await claim();
  if (!slot) {
    const cur = await Slot.findOne({ doctor: doctor._id, startAt });
    if (!cur || cur.status === 'blocked') throw new BadRequestError('Doctor is not available at this time');
    // self-heal: a marker whose appointment no longer holds the slot (cancelled directly in the database, expired hold)
    const stale = cur.appointment ? !(await Appointment.exists({ _id: cur.appointment, holdsSlot: true })) : (cur.status === 'held' && cur.holdExpiresAt && cur.holdExpiresAt < new Date());
    if (stale) { await Slot.updateOne({ _id: cur._id, status: cur.status }, { $set: FREE }); slot = await claim(); }
  }
  if (!slot) throw new ConflictError('This slot is already booked. Please pick another.');
  return slot;
}

const linkSlot = (slot, appointment) => Slot.updateOne({ _id: slot._id }, { $set: { appointment: appointment._id } });

// Free the slot of an appointment (only if the slot still belongs to it)
const releaseFor = (appt) => Slot.updateOne(
  { doctor: appt.doctor, startAt: appt.startAt, $or: [{ appointment: appt._id }, { appointment: null }] },
  { $set: FREE },
);

// Slots of one day for the booking page. Also honours appointments created without a Slot document (older data).
async function listSlots(doctor, date) {
  await expireHolds({ doctor: doctor._id });
  await ensureSlots(doctor, date);
  const [slots, taken] = await Promise.all([
    Slot.find({ doctor: doctor._id, date, status: { $ne: 'blocked' } }).sort({ startAt: 1 }),
    Appointment.find({ doctor: doctor._id, date, holdsSlot: true }).distinct('slot'),
  ]);
  const now = Date.now();
  return slots.map((s) => ({ time: s.time, booked: s.status !== 'open' || taken.includes(s.time), held: s.status === 'held', past: s.startAt.getTime() <= now }));
}

// Next free slot for a list of doctors (doctor cards: "Next available: Tue, 10:00")
async function nextAvailable(doctors, days = 14) {
  const out = new Map();
  if (!doctors.length) return out;
  const startAny = addDays(utcToZoned(Date.now(), 'UTC').date, -1);
  const taken = await Appointment.find({ doctor: { $in: doctors.map((d) => d._id) }, holdsSlot: true, date: { $gte: startAny, $lte: addDays(startAny, days + 3) } }).select('doctor date slot');
  const takenSet = new Set(taken.map((a) => `${a.doctor}|${a.date}|${a.slot}`));
  const now = Date.now();
  for (const d of doctors) {
    const first = utcToZoned(now, d.timezone).date;
    outer: for (let i = 0; i < days; i += 1) {
      const date = addDays(first, i);
      for (const time of timesFor(d, date)) {
        if (takenSet.has(`${d._id}|${date}|${time}`)) continue;
        const ms = zonedTimeToUtc(date, time, d.timezone);
        if (ms === null || ms <= now) continue;
        out.set(String(d._id), { date, time, startAt: new Date(ms) });
        break outer;
      }
    }
  }
  return out;
}

// Which doctors still have at least one free future slot on `date` (the "available on" filter)
async function doctorsFreeOn(doctors, date) {
  const taken = await Appointment.find({ doctor: { $in: doctors.map((d) => d._id) }, date, holdsSlot: true }).select('doctor slot');
  const takenSet = new Set(taken.map((a) => `${a.doctor}|${a.slot}`));
  const now = Date.now();
  return new Set(doctors.filter((d) => timesFor(d, date).some((time) => {
    if (takenSet.has(`${d._id}|${time}`)) return false;
    const ms = zonedTimeToUtc(date, time, d.timezone);
    return ms !== null && ms > now;
  })).map((d) => String(d._id)));
}

module.exports = { timesFor, ensureSlots, expireHolds, claimSlot, linkSlot, releaseFor, listSlots, nextAvailable, doctorsFreeOn };
