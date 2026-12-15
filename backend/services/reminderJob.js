// SCHEDULED JOBS with node-cron (runs every minute):
//   1) expire unpaid slot holds,  2) send 24-hour and 1-hour reminders for confirmed appointments.
// The reminder flag is set with an atomic updateOne ({ 'reminders.h24': false } in the filter), so even if the API runs on
// several servers, each reminder is sent exactly once.
const bus = require('../events/eventBus');
const logger = require('../config/logger');
const { Appointment } = require('../models');
const slots = require('./slotService');

const HOUR = 3600000;

async function runOnce(now = new Date()) {
  const expired = await slots.expireHolds();
  let sent = 0;
  const windows = [
    ['h1', { $gt: now, $lte: new Date(now.getTime() + HOUR) }],
    ['h24', { $gt: new Date(now.getTime() + HOUR), $lte: new Date(now.getTime() + 24 * HOUR) }],
  ];
  for (const [kind, range] of windows) {
    const due = await Appointment.find({ status: 'confirmed', startAt: range, [`reminders.${kind}`]: false }).select('_id');
    for (const { _id } of due) {
      const r = await Appointment.updateOne({ _id, [`reminders.${kind}`]: false }, { $set: { [`reminders.${kind}`]: true } });
      if (r.modifiedCount) { bus.publish('reminder', { appointmentId: String(_id), kind }); sent += 1; }
    }
  }
  if (expired || sent) logger.info('scheduler_tick', { expiredHolds: expired, reminders: sent });
  return { expired, sent };
}

let task;
function start() {
  if (task) return;
  const cron = require('node-cron');
  task = cron.schedule('* * * * *', () => runOnce().catch((e) => logger.error('scheduler_failed', { message: e.message })));
  logger.info('scheduler_started', { every: '1 minute' });
}
const stop = () => { if (task) { task.stop(); task = undefined; } };

module.exports = { runOnce, start, stop };
