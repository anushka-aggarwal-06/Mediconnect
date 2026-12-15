// Demo data: 1 admin, 8 doctors, 5 patients aur ~50 appointments (reports/aggregation dikhane ke liye).
// Run: npm run seed        (khali DB me)       npm run seed:reset   (sab hata ke dobara)
const { connectDB, disconnectDB } = require('../config/db');
const crypto = require('crypto');
const models = require('../models');
const { User, Doctor, Appointment, MedicalDocument, Medicine, HealthRecord } = models;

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
const CITIES = ['Patiala', 'Chandigarh', 'Rajpura', 'Ludhiana', 'Patiala', 'Rajpura', 'Chandigarh', 'Ludhiana'];
const LANGS = [['English', 'Hindi', 'Punjabi'], ['English', 'Hindi'], ['Punjabi', 'Hindi'], ['English', 'Hindi'], ['English', 'Punjabi'], ['Hindi', 'Punjabi'], ['English', 'Hindi'], ['English', 'Hindi', 'Punjabi']];
const QUALS = ['MBBS, MD (Cardiology)', 'MBBS, MD (Dermatology)', 'MBBS, MD (Pediatrics)', 'MBBS, DM (Neurology)', 'MBBS, MS (Ortho)', 'MBBS, MD (Medicine)', 'MBBS, DNB (Cardiology)', 'MBBS, DDVL'];
const MEDICINES = [
  ['Paracetamol 500mg', 'Paracetamol', 'tablet', '500mg', 'Pain / fever', '1 tablet every 6 hours'], ['Ibuprofen 400mg', 'Ibuprofen', 'tablet', '400mg', 'Pain / inflammation', '1 tablet after food, twice daily'],
  ['Amoxicillin 500mg', 'Amoxicillin', 'capsule', '500mg', 'Antibiotic', '1 capsule three times daily'], ['Azithromycin 500mg', 'Azithromycin', 'tablet', '500mg', 'Antibiotic', '1 tablet daily for 3 days'],
  ['Cetirizine 10mg', 'Cetirizine', 'tablet', '10mg', 'Allergy', '1 tablet at night'], ['Pantoprazole 40mg', 'Pantoprazole', 'tablet', '40mg', 'Acidity', '1 tablet before breakfast'],
  ['Metformin 500mg', 'Metformin', 'tablet', '500mg', 'Diabetes', '1 tablet twice daily with meals'], ['Atorvastatin 10mg', 'Atorvastatin', 'tablet', '10mg', 'Cholesterol', '1 tablet at night'],
  ['Amlodipine 5mg', 'Amlodipine', 'tablet', '5mg', 'Blood pressure', '1 tablet daily'], ['Telmisartan 40mg', 'Telmisartan', 'tablet', '40mg', 'Blood pressure', '1 tablet daily'],
  ['Aspirin 75mg', 'Aspirin', 'tablet', '75mg', 'Heart', '1 tablet after lunch'], ['Clopidogrel 75mg', 'Clopidogrel', 'tablet', '75mg', 'Heart', '1 tablet daily'],
  ['ORS Sachet', 'Oral rehydration salts', 'other', '', 'Dehydration', '1 sachet in 1 litre water'], ['Cough Syrup (Dextromethorphan)', 'Dextromethorphan', 'syrup', '10ml', 'Cough', '10ml three times daily'],
  ['Salbutamol Inhaler', 'Salbutamol', 'inhaler', '100mcg', 'Asthma', '2 puffs when needed'], ['Montelukast 10mg', 'Montelukast', 'tablet', '10mg', 'Asthma / allergy', '1 tablet at night'],
  ['Clotrimazole Cream', 'Clotrimazole', 'cream', '1%', 'Fungal infection', 'Apply twice daily'], ['Betamethasone Cream', 'Betamethasone', 'cream', '0.05%', 'Skin inflammation', 'Apply thin layer twice daily'],
  ['Doxycycline 100mg', 'Doxycycline', 'capsule', '100mg', 'Antibiotic / acne', '1 capsule twice daily'], ['Vitamin D3 60000 IU', 'Cholecalciferol', 'capsule', '60000 IU', 'Vitamin', '1 capsule weekly'],
  ['Vitamin B12', 'Methylcobalamin', 'tablet', '1500mcg', 'Vitamin', '1 tablet daily'], ['Iron + Folic Acid', 'Ferrous fumarate', 'tablet', '100mg', 'Anaemia', '1 tablet daily'],
  ['Calcium 500mg', 'Calcium carbonate', 'tablet', '500mg', 'Bones', '1 tablet daily'], ['Diclofenac Gel', 'Diclofenac', 'cream', '1%', 'Joint pain', 'Apply 3 times daily'],
  ['Gabapentin 300mg', 'Gabapentin', 'capsule', '300mg', 'Nerve pain', '1 capsule at night'], ['Sumatriptan 50mg', 'Sumatriptan', 'tablet', '50mg', 'Migraine', '1 tablet at onset'],
  ['Levetiracetam 500mg', 'Levetiracetam', 'tablet', '500mg', 'Epilepsy', '1 tablet twice daily'], ['Domperidone 10mg', 'Domperidone', 'tablet', '10mg', 'Nausea', '1 tablet before meals'],
  ['Ondansetron 4mg', 'Ondansetron', 'tablet', '4mg', 'Vomiting', '1 tablet when needed'], ['Zinc 20mg', 'Zinc sulphate', 'tablet', '20mg', 'Diarrhoea (children)', '1 tablet daily for 14 days'],
];
const PATIENTS = [['Demo Patient', 'patient@mediconnect.demo', '9876543210'], ['Riya Sharma', 'riya@mediconnect.demo', '9876500001'],
  ['Karan Mehta', 'karan@mediconnect.demo', '9876500002'], ['Simran Kaur', 'simran@mediconnect.demo', '9876500003'], ['Arjun Singh', 'arjun@mediconnect.demo', '9876500004']];

const dateStr = (offsetDays) => { const d = new Date(); d.setDate(d.getDate() + offsetDays); return d.toLocaleDateString('en-CA'); };

async function seed({ reset = false } = {}) {
  if (reset) await Promise.all(Object.values(models).map((m) => m.deleteMany({})));
  else if (await User.countDocuments()) return false;
  await Promise.all(Object.values(models).map((m) => m.init()));
  await Medicine.insertMany(MEDICINES.map(([name, generic, form, strength, category, defaultDosage]) => ({ name, generic, form, strength, category, defaultDosage })));

  await User.create({ name: 'Admin', email: 'admin@mediconnect.demo', password: PASSWORD, role: 'admin' });
  const patients = [];
  for (const [name, email, phone] of PATIENTS) patients.push(await User.create({ name, email, phone, password: PASSWORD, role: 'patient' }));
  const doctors = [];
  let di = 0;
  for (const [name, email, specialization, experience, fee, hospital, rating, bio] of DOCTORS) {
    const user = await User.create({ name, email, password: PASSWORD, role: 'doctor' });
    doctors.push(await Doctor.create({ user: user._id, specialization, experience, fee, hospital, rating, bio, city: CITIES[di], languages: LANGS[di], qualifications: QUALS[di], regNumber: `PMC-${20100 + di * 37}`, availability: availability([1, 2, 3, 4, 5, 6], SLOTS), rules: [1, 2, 3, 4, 5, 6].flatMap((day) => [{ day, startTime: '09:00', endTime: '12:00' }, { day, startTime: '14:00', endTime: '15:30' }]) }));
    di += 1;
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
    const paid = ['confirmed', 'completed'].includes(status) && roll < 8;
    const appt = { patient: patient._id, doctor: doctor._id, date, slot, status, fee: doctor.fee, paymentStatus: paid ? 'paid' : 'unpaid', roomId: status === 'confirmed' ? crypto.randomUUID() : '', reason: ['Regular checkup', 'Follow-up visit', 'Persistent pain', 'Skin rash', 'Fever and cold'][n % 5] };
    if (status === 'completed' && roll < 3) appt.prescription = { diagnosis: 'Routine care', medicines: [{ name: 'Paracetamol 500mg', dosage: '1 tablet twice daily', duration: '3 days' }], advice: 'Rest and drink fluids' };
    await Appointment.create(appt); created++;
  }
  await HealthRecord.create({ patient: patients[0]._id, bloodGroup: 'B+', allergies: [{ name: 'Penicillin', severity: 'severe' }, { name: 'Dust', severity: 'mild' }], conditions: [{ name: 'Mild hypertension', since: '2022' }], history: 'Appendectomy in 2015. No other surgeries.', emergencyContact: { name: 'Meera Sharma', phone: '9876500099' } });
  return { doctors: doctors.length, patients: patients.length, appointments: created, medicines: MEDICINES.length };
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
