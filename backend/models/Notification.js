// IN-APP NOTIFICATION (the bell icon). Email / SMS copies are sent by the channel services.
const mongoose = require('mongoose');

const notificationSchema = new mongoose.Schema({
  user: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
  type: { type: String, required: true },                   // e.g. appointment.confirmed, reminder.24h
  title: { type: String, required: true },
  message: { type: String, required: true },
  link: { type: String, default: '' },
  read: { type: Boolean, default: false },
  channels: { type: [String], default: ['in-app'] },
}, { timestamps: true, toJSON: { transform: (d, r) => { r.id = String(r._id); delete r._id; delete r.__v; return r; } } });

notificationSchema.index({ user: 1, read: 1, createdAt: -1 });
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 60 * 60 * 24 * 90 }); // data retention: auto-delete after 90 days

module.exports = mongoose.model('Notification', notificationSchema);
