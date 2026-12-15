// VIDEO CONSULTATION access control. A short-lived ROOM TOKEN (JWT, audience "consult") is issued only after we verify that the
// caller is the patient or the doctor of a CONFIRMED video appointment. The Socket.io server accepts nothing else.
const jwt = require('jsonwebtoken');
const env = require('../config/env');
const { Appointment, Doctor } = require('../models');
const { NotFoundError, ForbiddenError, BadRequestError } = require('../utils/errors');
const { iceServers } = require('../utils/signing');

async function roleIn(user, appt) {
  if (user.role === 'patient' && appt.patient.equals(user._id)) return 'patient';
  if (user.role === 'doctor') { const d = await Doctor.findOne({ user: user._id }); if (d && appt.doctor.equals(d._id)) return 'doctor'; }
  return null;
}

// Users may join from CONSULT_EARLY_MINUTES before the start until 1 hour after the end (only enforced when CONSULT_STRICT_WINDOW=true)
function checkWindow(appt, now = Date.now()) {
  if (!env.CONSULT_STRICT_WINDOW || !appt.startAt) return;
  const opens = appt.startAt.getTime() - env.CONSULT_EARLY_MINUTES * 60000;
  const closes = (appt.endAt || appt.startAt).getTime() + 60 * 60000;
  if (now < opens) throw new BadRequestError(`The consultation room opens ${env.CONSULT_EARLY_MINUTES} minutes before the appointment`);
  if (now > closes) throw new BadRequestError('This consultation time has passed');
}

async function loadForUser(user, appointmentId) {
  const appt = await Appointment.findById(appointmentId);
  if (!appt) throw new NotFoundError('Appointment not found');
  const role = await roleIn(user, appt);
  if (!role) throw new ForbiddenError('This is not your appointment');
  return { appt, role };
}

async function issueToken(user, appointmentId) {
  const { appt, role } = await loadForUser(user, appointmentId);
  if (appt.status !== 'confirmed') throw new BadRequestError('The video room is available only for confirmed appointments');
  if (appt.mode !== 'video' || !appt.roomId) throw new BadRequestError('This is not a video appointment');
  checkWindow(appt);
  const expiresIn = `${env.CONSULT_TOKEN_MINUTES}m`;
  const token = jwt.sign({ uid: user.id, role, appt: appt.id, room: appt.roomId, name: user.name }, env.JWT_SECRET, { audience: 'consult', expiresIn });
  return { token, role, roomId: appt.roomId, expiresInMinutes: env.CONSULT_TOKEN_MINUTES, iceServers: iceServers(user.id), appointment: appt };
}

const verifyToken = (token) => jwt.verify(token, env.JWT_SECRET, { audience: 'consult' });

module.exports = { roleIn, loadForUser, issueToken, verifyToken, checkWindow };
