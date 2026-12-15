// EVENT-DRIVEN design with Node's EventEmitter (a core module).
// Booking code only says "something happened" (publish). Notification, audit and cache code listens (subscribe).
// This keeps the services loosely coupled - the same idea a message broker gives you in a microservice setup.
const { EventEmitter } = require('events');

class Bus extends EventEmitter {
  publish(event, payload) {
    // listeners are isolated: one failing listener must never break the booking request
    for (const l of this.listeners(event)) {
      try { const r = l(payload); if (r && typeof r.catch === 'function') r.catch((e) => this.emit('listener_error', { event, error: e })); }
      catch (e) { this.emit('listener_error', { event, error: e }); }
    }
    return this.listenerCount(event) > 0;
  }
}
const bus = new Bus();
bus.setMaxListeners(30);
// 'error' style event that is always handled (an EventEmitter with an unhandled 'error' event would crash the process)
bus.on('listener_error', ({ event, error }) => require('../config/logger').error('event_listener_failed', { event, message: error.message }));

module.exports = bus;
