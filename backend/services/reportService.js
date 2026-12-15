// AGGREGATION PIPELINES: reports ke liye ($group, $lookup, $unwind, $project, $sort).
const { User, Doctor, Appointment, MedicalDocument, Payment } = require('../models');

async function summary() {
  const [roles, byStatus, doctors, documents, money] = await Promise.all([
    User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
    Appointment.statusStats(),
    Doctor.countDocuments({ isActive: true }),
    MedicalDocument.countDocuments(),
    Payment.aggregate([{ $match: { status: { $in: ['paid', 'refunded', 'partial_refund'] } } }, { $group: { _id: null, gross: { $sum: '$amount' }, refunded: { $sum: '$refundAmount' }, platformFee: { $sum: '$platformFee' }, count: { $sum: 1 } } }]),
  ]);
  const users = Object.fromEntries(roles.map((r) => [r._id, r.count]));
  const statuses = Object.fromEntries(byStatus.map((s) => [s._id, s.count]));
  const total = byStatus.reduce((n, s) => n + s.count, 0);
  return { users: { patient: users.patient || 0, doctor: users.doctor || 0, admin: users.admin || 0 }, activeDoctors: doctors, documents, appointments: { total, byStatus: statuses },
    revenue: { payments: money[0]?.count || 0, gross: money[0]?.gross || 0, refunded: money[0]?.refunded || 0, platformFee: money[0]?.platformFee || 0 } };
}

// Har doctor ke kitne appointments, kitne complete, aur estimated revenue (completed x fee)
function byDoctor(limit = 10) {
  return Appointment.aggregate([
    { $group: { _id: '$doctor', total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } }, pending: { $sum: { $cond: [{ $eq: ['$status', 'pending'] }, 1, 0] } } } },
    { $lookup: { from: 'doctors', localField: '_id', foreignField: '_id', as: 'doctor' } }, { $unwind: '$doctor' },
    { $lookup: { from: 'users', localField: 'doctor.user', foreignField: '_id', as: 'user' } }, { $unwind: '$user' },
    { $project: { _id: 0, doctorId: { $toString: '$_id' }, name: '$user.name', specialization: '$doctor.specialization', total: 1, completed: 1, pending: 1, revenue: { $multiply: ['$completed', '$doctor.fee'] } } },
    { $sort: { total: -1, name: 1 } },
    { $limit: limit },
  ]);
}

// Mahine ke hisaab se appointments (date "YYYY-MM-DD" ke pehle 7 characters)
function monthly() {
  return Appointment.aggregate([
    { $group: { _id: { $substrBytes: ['$date', 0, 7] }, total: { $sum: 1 }, completed: { $sum: { $cond: [{ $eq: ['$status', 'completed'] }, 1, 0] } } } },
    { $project: { _id: 0, month: '$_id', total: 1, completed: 1 } },
    { $sort: { month: 1 } },
  ]);
}

module.exports = { summary, byDoctor, monthly };
