// NOTIFICATION ORCHESTRATION. Booking code publishes events on the event bus; this file listens and decides WHO is told, on WHICH
// channels: in-app (always), email, SMS (important events only). Failures in one channel never affect the others.
const bus = require('../events/eventBus');
const logger = require('../config/logger');
const { Notification, Appointment } = require('../models');
const { sendEmail, sendSms } = require('./channels');

const when = (a) => {
  const [h, m] = a.slot.split(':').map(Number);
  const day = new Date(`${a.date}T00:00:00Z`).toLocaleDateString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return `${day} at ${h % 12 || 12}:${String(m).padStart(2, '0')} ${h >= 12 ? 'PM' : 'AM'} (${a.timezone})`;
};

const load = (id) => Appointment.findById(id).populate('patient', 'name email phone').populate({ path: 'doctor', populate: { path: 'user', select: 'name email phone' } });

async function notify(user, { type, title, message, link = '', sms = false }) {
  if (!user) return;
  const channels = ['in-app'];
  try { await Notification.create({ user: user._id, type, title, message, link, channels }); } catch (e) { logger.error('notification_save_failed', { type, message: e.message }); }
  const text = `${message}\n\n- MediConnect`;
  await Promise.allSettled([
    sendEmail({ to: user.email, subject: `MediConnect: ${title}`, text }),
    sms ? sendSms({ to: user.phone, text: `MediConnect: ${message}` }) : Promise.resolve(),
  ]).then((rs) => rs.forEach((r) => r.status === 'rejected' && logger.error('notification_channel_failed', { type, message: r.reason?.message })));
}

const handlers = {
  async 'appointment.confirmed'({ appointmentId, by }) {
    const a = await load(appointmentId); if (!a) return;
    const patientLink = '/app/patient/appointments';
    await notify(a.patient, { type: 'appointment.confirmed', title: 'Appointment confirmed', message: `Your ${a.mode} consultation with ${a.doctor.user.name} is confirmed for ${when(a)}.`, link: patientLink, sms: true });
    if (by === 'system') await notify(a.doctor.user, { type: 'appointment.new', title: 'New appointment', message: `${a.patient.name} booked ${when(a)}.`, link: `/app/doctor/appointments/${a.id}` });
  },
  async 'appointment.booked'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.doctor.user, { type: 'appointment.request', title: 'New appointment request', message: `${a.patient.name} requested ${when(a)}.`, link: `/app/doctor/appointments/${a.id}` });
  },
  async 'appointment.rejected'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.patient, { type: 'appointment.rejected', title: 'Appointment declined', message: `${a.doctor.user.name} could not accept your request for ${when(a)}. Please pick another slot.`, link: '/doctors' });
  },
  async 'appointment.cancelled'({ appointmentId, by, refundAmount }) {
    const a = await load(appointmentId); if (!a) return;
    const refund = refundAmount > 0 ? ` Rs. ${refundAmount} will be refunded.` : '';
    if (by === 'patient') await notify(a.doctor.user, { type: 'appointment.cancelled', title: 'Appointment cancelled', message: `${a.patient.name} cancelled ${when(a)}.`, link: '/app/doctor/appointments' });
    else if (by !== 'system') await notify(a.patient, { type: 'appointment.cancelled', title: 'Appointment cancelled', message: `Your appointment on ${when(a)} was cancelled by ${by === 'doctor' ? a.doctor.user.name : 'the clinic'}.${refund}`, link: '/app/patient/appointments', sms: true });
    if (by === 'patient' && refund) await notify(a.patient, { type: 'payment.refund', title: 'Refund initiated', message: `You cancelled ${when(a)}.${refund}`, link: '/app/patient/appointments' });
  },
  async 'appointment.completed'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.patient, { type: 'appointment.completed', title: 'Visit completed', message: `Your visit with ${a.doctor.user.name} is complete. Please rate your experience.`, link: '/app/patient/appointments' });
  },
  async 'appointment.rescheduled'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.doctor.user, { type: 'appointment.rescheduled', title: 'Appointment rescheduled', message: `${a.patient.name} moved the visit to ${when(a)}.`, link: `/app/doctor/appointments/${a.id}` });
    await notify(a.patient, { type: 'appointment.rescheduled', title: 'Appointment rescheduled', message: `Your visit with ${a.doctor.user.name} is now ${when(a)}.`, link: '/app/patient/appointments', sms: true });
  },
  async 'prescription.created'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.patient, { type: 'prescription.created', title: 'Prescription ready', message: `${a.doctor.user.name} added a digital prescription. You can download the signed PDF.`, link: '/app/patient/appointments' });
  },
  async 'reminder'({ appointmentId, kind }) {
    const a = await load(appointmentId); if (!a) return;
    const lead = kind === 'h1' ? 'starts within the hour' : 'is coming up within 24 hours';
    await notify(a.patient, { type: `reminder.${kind}`, title: 'Appointment reminder', message: `Your ${a.mode} consultation with ${a.doctor.user.name} ${lead}: ${when(a)}.`, link: '/app/patient/appointments', sms: true });
    await notify(a.doctor.user, { type: `reminder.${kind}`, title: 'Appointment reminder', message: `${a.patient.name} - ${when(a)} ${lead}.`, link: `/app/doctor/appointments/${a.id}`, sms: kind === 'h1' });
  },
  async 'consult.doctor-ready'({ appointmentId }) {
    const a = await load(appointmentId); if (!a) return;
    await notify(a.patient, { type: 'consult.ready', title: 'Doctor is in the waiting room', message: `${a.doctor.user.name} is ready. Join the video consultation now.`, link: `/app/consult/${a.id}` });
  },
};

let started = false;
function start() {
  if (started) return; started = true;
  for (const [event, fn] of Object.entries(handlers)) bus.on(event, (p) => fn(p));
  // reminders and prescription events use short names on the bus
  logger.info('notification_listeners_ready', { events: Object.keys(handlers) });
}

module.exports = { start, notify, handlers };
