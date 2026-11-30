// USER MODEL: patient, doctor aur admin teeno ek hi collection me (role field se alag).
const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const { ConflictError } = require('../utils/errors');

const userSchema = new mongoose.Schema({
  name: { type: String, required: [true, 'Name is required'], trim: true, minlength: [2, 'Name must be at least 2 characters'], maxlength: [80, 'Name is too long'] },
  email: { type: String, required: [true, 'Email is required'], unique: true, lowercase: true, trim: true, match: [/^\S+@\S+\.\S+$/, 'Please enter a valid email'] },
  password: { type: String, required: [true, 'Password is required'], minlength: [6, 'Password must be at least 6 characters'], select: false }, // select:false => query me by default nahi aata
  role: { type: String, enum: { values: ['patient', 'doctor', 'admin'], message: 'Role must be patient, doctor or admin' }, default: 'patient' },
  phone: { type: String, match: [/^\d{10}$/, 'Phone must be 10 digits'], default: '' },
  avatar: { type: String, default: '' },
  isActive: { type: Boolean, default: true },
}, {
  timestamps: true,
  toJSON: { virtuals: true, transform: (doc, ret) => { delete ret.password; delete ret.__v; delete ret._id; return ret; } },
});

// ---- MONGOOSE MIDDLEWARE (pre hook): save se pehle password hash ----
userSchema.pre('save', async function () {
  if (!this.isModified('password')) return;
  this.password = await bcrypt.hash(this.password, 10);
});

// ---- ERROR-HANDLING MIDDLEWARE (post hook): duplicate email ko friendly 409 error me badalna ----
userSchema.post('save', function (err, doc, next) {
  next(err.code === 11000 ? new ConflictError('Email already registered') : err);
});

// ---- VIRTUAL: database me store nahi hota, sirf calculate hota hai ----
userSchema.virtual('initials').get(function () {
  return this.name.split(' ').map((w) => w[0]).slice(0, 2).join('').toUpperCase();
});

// ---- INSTANCE METHOD ----
userSchema.methods.comparePassword = function (candidate) { return bcrypt.compare(candidate, this.password); };

// ---- STATIC METHOD: poori model par call hota hai: User.findByEmailWithPassword(...) ----
userSchema.statics.findByEmailWithPassword = function (email) {
  return this.findOne({ email: String(email).toLowerCase() }).select('+password');
};

module.exports = mongoose.model('User', userSchema);
