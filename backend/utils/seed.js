// Demo data: 1 admin, 8 doctors, 5 patients aur ~50 appointments (reports/aggregation dikhane ke liye).
// Run: npm run seed        (khali DB me)       npm run seed:reset   (sab hata ke dobara)
const { connectDB, disconnectDB } = require('../config/db');
const { User, Doctor, Appointment, MedicalDocument } = require('../models');

const PASSWORD = 'Demo@123';
const SLOTS = ['09:00', '09:30', '10:00', '10:30', '11:00', '11:30', '14:00', '14:30', '15:00'];
const availability = (days, slots) => days.map((day) => ({ day, slots }));
const DOCTORS = [
  ['Dr. Aarav Sharma', 'dr.sharma@mediconnect.demo', 'Cardiologist', 15, 800, 'Heart Care Clinic, Patiala', 4.8, 'Heart disease, BP and cholesterol management.'],
  ['Dr. Priya Verma', 'dr.verma@mediconnect.demo', 'Dermatologist', 9, 600, 'SkinGlow Centre, Chandigarh', 4.6, 'Acne, allergies and hair or skin treatments.'],
  ['Dr. Rohan Gill', 'dr.gill@mediconnect.demo', 'Pediatrician', 12, 500, 'Little Stars Hospital, Rajpura', 4.9, 'Child health, vaccination and growth checkups.'],
  ['Dr. Neha Kapoor', 'dr.kapoor@mediconnect.demo', 'Neurologist', 11, 1000, 'NeuroPlus, Ludhiana', 4.7, 'Migraine, epilepsy and nerve disorders.'],
  ['Dr. Vikram Singh', 'dr.singh@mediconnect.demo', 'Orthopedic', 18, 900, 'BoneCare Hospital, Patiala', 4.5, 'Joint pain, fractures and sports injuries.'],
  ['Dr. Ananya Mehta', 'dr.mehta@mediconnect.demo', 'General Physician', 7, 300, 'City Clinic, Rajpura', 4.4, 'Fever, infections and general health checkups.'],
  ['Dr. Kabir Malhotra', 'dr.malhotra@mediconnect.demo', 'Cardiologist', 8, 700, 'Heartline Hospital, Chandigarh', 4.3, 'Preventive cardiology and ECG screening.'],
  ['Dr. Sara Bedi', 'dr.bedi@mediconnect.demo', 'Dermatologist', 6, 450, 'Clear Skin Clinic, Ludhiana', 4.2, 'Cosmetic dermatology and skin allergies.'],
];
const PATIENTS = [['Demo Patient', 'patient@mediconnect.demo', '9876543210'], ['Riya Sharma', 'riya@mediconnect.demo', '9876500001'],
  ['Karan Mehta', 'karan@mediconnect.demo', '9876500002'], ['Simran Kaur', 'simran@mediconnect.demo', '9876500003'], ['Arjun Singh', 'arjun@mediconnect.demo', '9876500004']];

const dateStr = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return d.toLocaleDateString('en-CA'); };

async function seed({ reset = false } = {}) {
  if (reset) await Promise.all([User, Doctor, Appointment, MedicalDocument].map((m) => m.deleteMany({})));
  else if (await User.countDocuments()) return false;
  await Promise.all([User, Doctor, Appointment, MedicalDocument].map((m) => m.init()));

  await User.create({ name: 'Admin', email: 'admin@mediconnect.demo', password: PASSWORD, role: 'admin' });
  const patients = [];
  for (const [name, email, phone] of PATIENTS) patients.push(await User.create({ name, email, phone, password: PASSWORD, role: 'patient' }));
  const doctors = [];
  for (const [name, email, specialization, experience, fee, hospital, rating, bio] of DOCTORS) {
    const user = await User.create({ name, email, password: PASSWORD, role: 'doctor' });
    doctors.push(await Doctor.create({ user: user._id, specialization, experience, fee, hospital, rating, bio, availability: availability([1, 2, 3, 4, 5, 6], SLOTS) }));
  }

  // ~50 appointments: pichle 60 din (zyada completed) + aane wale 10 din (pending/confirmed)
  let n = 0; const used = new Set(); let created = 0;
  for (let i = 0; created < 50 && i < 400; i++) {
    n = (n * 31 + 7 + i) % 9973;
    const doctor = doctors[n % doctors.length];
    const patient = patients[(n >> 2) % patients.length];
    const offset = (n % 70) - 60;                                 // -60 .. +9
    const date = dateStr(offset);
    const day = new Date(date + 'T00:00:00').getDay();
    if (day === 0 || offset === 0) continue;
    const slot = SLOTS[(n >> 3) % SLOTS.length];
    const key = `${doctor._id}${date}${slot}`;
    if (used.has(key)) continue; used.add(key);
    const past = offset < 0;
    const roll = n % 10;
    const status = past ? (roll < 7 ? 'completed' : roll < 9 ? 'cancelled' : 'rejected') : (roll < 5 ? 'pending' : 'confirmed');
    const appt = { patient: patient._id, doctor: doctor._id, date, slot, status, reason: ['Regular checkup', 'Follow-up visit', 'Persistent pain', 'Skin rash', 'Fever and cold'][n % 5] };
    if (status === 'completed' && roll < 3) appt.prescription = { diagnosis: 'Routine care', medicines: [{ name: 'Paracetamol 500mg', dosage: '1 tablet twice daily', duration: '3 days' }], advice: 'Rest and drink fluids' };
    await Appointment.create(appt); created++;
  }
  return { doctors: doctors.length, patients: patients.length, appointments: created };
}

module.exports = { seed, PASSWORD };

if (require.main === module) {
  (async () => {
    try {
      await connectDB();
      const result = await seed({ reset: process.argv.includes('--reset') });
      console.log(result ? `Seeded: ${JSON.stringify(result)} + 1 admin` : 'Database already has data. Use "npm run seed:reset" to start fresh.');
      console.log(`Demo logins (password ${PASSWORD}): admin@mediconnect.demo | dr.sharma@mediconnect.demo | patient@mediconnect.demo`);
    } catch (e) { console.error(e.message); process.exitCode = 1; } finally { await disconnectDB(); }
  })();
}
