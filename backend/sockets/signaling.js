// SOCKET.IO SIGNALLING SERVER for WebRTC.
// Video/audio never pass through this server - browsers connect peer-to-peer (or through a TURN relay). This server only carries the
// small "signalling" messages the browsers need to find each other:
//   1. doctor creates an SDP OFFER        -> webrtc:offer
//   2. patient answers with an SDP ANSWER -> webrtc:answer
//   3. both sides send ICE candidates     -> webrtc:ice-candidate  (STUN discovers public addresses, TURN relays if direct fails)
// Extra: waiting room (patient waits until the doctor admits), in-room chat (saved, encrypted) and file-share notices.
const { Server } = require('socket.io');
const env = require('../config/env');
const logger = require('../config/logger');
const bus = require('../events/eventBus');
const { Appointment, ConsultMessage, MedicalDocument } = require('../models');
const consult = require('../services/consultService');
const audit = require('../services/auditService');

const rooms = new Map();        // roomId -> { doctor: socketId|null, patient: socketId|null, admitted: boolean }
const state = (room) => { if (!rooms.has(room)) rooms.set(room, { doctor: null, patient: null, admitted: false }); return rooms.get(room); };
const fakeReq = (socket) => ({ user: { _id: socket.data.uid, role: socket.data.role }, ip: socket.handshake.address, headers: socket.handshake.headers });

function attach(httpServer) {
  const allowed = env.CLIENT_URL.split(',').map((s) => s.trim());
  const io = new Server(httpServer, {
    cors: { origin: (origin, cb) => cb(null, !origin || allowed.includes(origin) || (env.NODE_ENV !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin))), credentials: true },
    maxHttpBufferSize: 64 * 1024,      // signalling messages are tiny; refuse big payloads
  });

  // Only holders of a valid room token may connect
  io.use((socket, next) => {
    try {
      const p = consult.verifyToken(socket.handshake.auth?.token);
      socket.data = { uid: p.uid, role: p.role, appt: p.appt, room: p.room, name: p.name };
      next();
    } catch { next(new Error('Invalid or expired room token')); }
  });

  io.on('connection', (socket) => {
    const { room, role, appt, name, uid } = socket.data;
    const st = state(room);
    const other = role === 'doctor' ? 'patient' : 'doctor';
    const roomHas = (who) => st[who] && io.sockets.sockets.has(st[who]);

    socket.on('consult:join', async () => {
      socket.join(room);
      st[role] = socket.id;
      audit.record(fakeReq(socket), 'consult.join', 'appointment', appt, { role });
      try {
        const history = await ConsultMessage.find({ appointment: appt }).sort({ at: 1 }).limit(200);
        socket.emit('chat:history', history.map((m) => m.toJSON()));
      } catch (e) { logger.warn('chat_history_failed', { message: e.message }); }

      socket.to(room).emit('consult:joined', { role, name });
      if (role === 'doctor') {
        bus.publish('consult.doctor-ready', { appointmentId: appt });
        socket.emit('consult:state', { admitted: st.admitted, patientPresent: roomHas('patient') });
        if (roomHas('patient') && !st.admitted) socket.emit('consult:patient-waiting', { name: 'Patient' });
        if (roomHas('patient') && st.admitted) io.to(room).emit('consult:ready', { initiator: 'doctor' });
      } else if (st.admitted) {
        socket.emit('consult:admitted');
        if (roomHas('doctor')) io.to(room).emit('consult:ready', { initiator: 'doctor' });
      } else {
        socket.emit('consult:waiting', { doctorPresent: roomHas('doctor') });          // WAITING ROOM
        if (roomHas('doctor')) io.to(st.doctor).emit('consult:patient-waiting', { name });
      }
    });

    // Doctor lets the patient in
    socket.on('consult:admit', async () => {
      if (role !== 'doctor') return;
      st.admitted = true;
      await Appointment.updateOne({ _id: appt, consultStartedAt: { $exists: false } }, { $set: { consultStartedAt: new Date() } }).catch(() => {});
      if (roomHas('patient')) { io.to(st.patient).emit('consult:admitted'); io.to(room).emit('consult:ready', { initiator: 'doctor' }); }
    });

    // WebRTC signalling relay: forwarded only to the other person, and only after the patient was admitted
    for (const evt of ['webrtc:offer', 'webrtc:answer', 'webrtc:ice-candidate']) {
      socket.on(evt, (payload) => {
        if (!st.admitted || !payload || JSON.stringify(payload).length > 20000) return;
        socket.to(room).emit(evt, payload);
      });
    }

    socket.on('chat:message', async (payload, ack) => {
      const text = String(payload?.text || '').replace(/[<>]/g, '').trim().slice(0, 1000);
      if (!text || (role === 'patient' && !st.admitted)) return ack?.({ ok: false });
      try {
        const saved = await ConsultMessage.create({ appointment: appt, sender: uid, senderName: name, role, text });
        io.to(room).emit('chat:message', saved.toJSON());
        ack?.({ ok: true });
      } catch (e) { logger.error('chat_save_failed', { message: e.message }); ack?.({ ok: false }); }
    });

    // A file was uploaded through POST /api/consults/:id/files; tell the other person
    socket.on('consult:file', async ({ documentId } = {}) => {
      try {
        const doc = await MedicalDocument.findOne({ _id: documentId, appointment: appt });
        if (!doc) return;
        const saved = await ConsultMessage.create({ appointment: appt, sender: uid, senderName: name, role, text: `Shared a file: ${doc.title}`, kind: 'file', documentId: String(doc.id) });
        io.to(room).emit('chat:message', saved.toJSON());
      } catch (e) { logger.warn('file_notice_failed', { message: e.message }); }
    });

    socket.on('consult:end', async () => {
      if (role !== 'doctor') return;
      st.admitted = false;
      await Appointment.updateOne({ _id: appt }, { $set: { consultEndedAt: new Date() } }).catch(() => {});
      io.to(room).emit('consult:ended', { by: name });
    });

    socket.on('disconnect', () => {
      if (st[role] === socket.id) st[role] = null;
      socket.to(room).emit('consult:left', { role, name });
      if (!roomHas(other) && !roomHas(role)) rooms.delete(room);
    });
  });

  return io;
}

module.exports = { attach, rooms };
