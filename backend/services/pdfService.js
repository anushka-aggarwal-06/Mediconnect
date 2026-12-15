// PRESCRIPTION PDF with pdfkit. The document is STREAMED straight into the HTTP response (no temp file on disk).
// It carries the doctor's registration number, a digital-signature code and a link anyone can use to verify it.
const PDFDocument = require('pdfkit');
const env = require('../config/env');

const BRAND = '#4f46e5';

function writePrescription(stream, { appointment: a, doctor, patient }) {
  const rx = a.prescription;
  const doc = new PDFDocument({ size: 'A4', margin: 48, info: { Title: `Prescription ${rx.code}`, Author: rx.signedBy || 'MediConnect', Subject: 'Digital prescription' } });
  doc.pipe(stream);

  // header band
  doc.rect(0, 0, doc.page.width, 78).fill(BRAND);
  doc.fillColor('#fff').fontSize(22).font('Helvetica-Bold').text('MediConnect', 48, 24);
  doc.fontSize(10).font('Helvetica').text('Telemedicine & Doctor Appointment Platform', 48, 52);
  doc.fontSize(10).text('DIGITAL PRESCRIPTION', 0, 32, { align: 'right', width: doc.page.width - 48 });

  // doctor / patient
  doc.fillColor('#1d2b36');
  let y = 100;
  doc.font('Helvetica-Bold').fontSize(13).text(rx.signedBy || doctor.name, 48, y);
  doc.font('Helvetica').fontSize(10).fillColor('#54656f')
    .text([doctor.specialization, doctor.qualifications].filter(Boolean).join(' | '), 48, y + 18)
    .text(doctor.hospital || '', 48, y + 32)
    .text(`Reg. No: ${rx.regNumber || doctor.regNumber || 'N/A'}`, 48, y + 46);
  doc.fillColor('#1d2b36').font('Helvetica-Bold').fontSize(10).text('Patient', 340, y);
  doc.font('Helvetica').fillColor('#54656f')
    .text(rx.patientName || patient.name, 340, y + 14)
    .text(`Date of visit: ${a.date} ${a.slot} (${a.timezone})`, 340, y + 28)
    .text(`Issued: ${new Date(rx.signedAt).toISOString().slice(0, 10)}`, 340, y + 42);
  doc.moveTo(48, y + 70).lineTo(doc.page.width - 48, y + 70).strokeColor('#cfdde3').stroke();

  // diagnosis
  y += 88;
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(11).text('DIAGNOSIS', 48, y);
  doc.fillColor('#1d2b36').font('Helvetica').fontSize(11).text(rx.diagnosis, 48, y + 16, { width: doc.page.width - 96 });

  // medicines table
  y = doc.y + 18;
  doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(11).text('Rx  MEDICINES', 48, y);
  y += 20;
  doc.rect(48, y, doc.page.width - 96, 20).fill('#eef2ff');
  doc.fillColor('#3730a3').fontSize(9.5).text('#', 56, y + 6).text('Medicine', 80, y + 6).text('Dosage', 330, y + 6).text('Duration', 450, y + 6);
  y += 24;
  doc.font('Helvetica').fillColor('#1d2b36').fontSize(10.5);
  rx.medicines.forEach((m, i) => {
    if (y > doc.page.height - 190) { doc.addPage(); y = 60; }
    doc.text(String(i + 1), 56, y).text(m.name, 80, y, { width: 240 }).text(m.dosage, 330, y, { width: 110 }).text(m.duration || '-', 450, y, { width: 90 });
    y = Math.max(doc.y, y + 16) + 6;
    doc.moveTo(48, y - 3).lineTo(doc.page.width - 48, y - 3).strokeColor('#eef3f5').stroke();
  });

  if (rx.advice) {
    y += 8;
    doc.fillColor(BRAND).font('Helvetica-Bold').fontSize(11).text('ADVICE', 48, y);
    doc.fillColor('#1d2b36').font('Helvetica').fontSize(10.5).text(rx.advice, 48, y + 16, { width: doc.page.width - 96 });
  }

  // signature block
  let sy = Math.max(doc.y + 30, doc.page.height - 150);   // keep the signature block above the bottom margin
  if (sy > doc.page.height - 130) { doc.addPage(); sy = 60; }
  doc.moveTo(48, sy).lineTo(doc.page.width - 48, sy).strokeColor('#cfdde3').stroke();
  doc.fillColor('#1d2b36').font('Helvetica-Bold').fontSize(10).text(`Digitally signed by ${rx.signedBy || doctor.name}`, 48, sy + 10);
  doc.font('Helvetica').fillColor('#54656f').fontSize(9)
    .text(`Signed at: ${new Date(rx.signedAt).toUTCString()}`, 48, sy + 24)
    .text(`Verification code: ${rx.code}`, 48, sy + 37)
    .text(`Verify online: ${env.PUBLIC_URL}/verify/${rx.code}`, 48, sy + 50)
    .text('Any change to this prescription invalidates the digital signature. This is a computer generated document.', 48, sy + 66, { width: doc.page.width - 96 });
  doc.end();
}

module.exports = { writePrescription };
