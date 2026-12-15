import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import * as appointmentService from '../../services/appointmentService';
import * as documentService from '../../services/documentService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatDate, formatTime } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import StatusBadge from '../../components/ui/StatusBadge';
import Avatar from '../../components/ui/Avatar';
import FormField from '../../components/ui/FormField';
import PrescriptionView from '../../components/PrescriptionView';
import MedicineInput from '../../components/MedicineInput';
import * as recordService from '../../services/recordService';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';

const blank = () => ({ name: '', dosage: '', duration: '' });

// NESTED ROUTE with route parameter: /app/doctor/appointments/:id
export default function DoctorAppointmentDetail() {
  const { id } = useParams();
  const toast = useToast();
  const appt = useFetch(() => appointmentService.get(id), [id]);
  const docs = useFetch(() => appointmentService.documents(id), [id]);
  const summary = useFetch(() => appt.data ? recordService.patientSummary(appt.data.patient.id) : Promise.resolve(null), [appt.data?.patient?.id]); // audited on the server
  const [notes, setNotes] = useState(null);
  const [rx, setRx] = useState({ diagnosis: '', advice: '', medicines: [blank()] });
  const [rxErrors, setRxErrors] = useState([]);
  const [busy, setBusy] = useState('');

  if (appt.loading) return <Spinner />;
  if (appt.error) return <><ErrorAlert message={appt.error} /><Link to="/app/doctor/appointments">← Back</Link></>;
  const a = appt.data;
  const currentNotes = notes ?? a.notes ?? '';

  const setStatus = async (status) => {
    setBusy(status);
    try { await appointmentService.setStatus(id, status, currentNotes); toast.success(`Appointment ${status}.`); appt.reload(); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(''); }
  };
  const updateMed = (i, key, value) => setRx({ ...rx, medicines: rx.medicines.map((m, idx) => (idx === i ? { ...m, [key]: value } : m)) });
  const submitRx = async (e) => {
    e.preventDefault();
    const errs = [];
    if (rx.diagnosis.trim().length < 3) errs.push('Diagnosis is required');
    if (!rx.medicines.some((m) => m.name.trim() && m.dosage.trim())) errs.push('Add at least one medicine with a name and dosage');
    setRxErrors(errs);
    if (errs.length) return;
    setBusy('rx');
    try {
      await appointmentService.prescribe(id, { diagnosis: rx.diagnosis, advice: rx.advice, medicines: rx.medicines.filter((m) => m.name.trim()) });
      toast.success('Prescription saved.'); appt.reload();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(''); }
  };
  const download = async (d) => { try { await documentService.download(d); } catch (err) { toast.error(getErrorMessage(err)); } };

  return (
    <>
      <PageHeader title="Appointment details" subtitle={`${formatDate(a.date)} at ${formatTime(a.slot)}`}>{a.status === 'confirmed' && a.mode === 'video' && a.roomId && <Link to={`/app/consult/${a.id}`} className="btn btn-success"><i className="bi bi-camera-video me-1" />Start video call</Link>}<Link to="/app/doctor/appointments" className="btn btn-outline-secondary"><i className="bi bi-arrow-left me-1" />Back</Link></PageHeader>
      <div className="row g-4">
        <div className="col-lg-5">
          <div className="card mb-4"><div className="card-body">
            <h6 className="text-muted text-uppercase small">Patient</h6>
            <div className="d-flex align-items-center gap-3 mb-3"><Avatar name={a.patient.name} src={a.patient.avatar} size={56} />
              <div><div className="fw-semibold fs-5">{a.patient.name}</div><div className="small text-muted">{a.patient.email}</div><div className="small text-muted">{a.patient.phone || 'No phone provided'}</div></div></div>
            <h6 className="text-muted text-uppercase small mt-4">Visit</h6>
            <p className="mb-1"><StatusBadge status={a.status} /></p>
            <p className="mb-1"><strong>Reason:</strong> {a.reason}</p>
            <p className="mb-0 small text-muted">{a.mode === 'video' ? 'Video consultation' : 'In-person'} · {a.paymentStatus === 'paid' ? `Paid ₹${a.fee}` : 'Pay at clinic'}</p>
          </div></div>
          <div className="card mb-4"><div className="card-body">
            <h6 className="mb-2"><i className="bi bi-shield-lock me-1 text-primary" />Patient health summary</h6>
            {summary.loading ? <Spinner small text="" /> : !summary.data ? <p className="small text-muted mb-0">Not available.</p> : (
              <ul className="list-unstyled small mb-0">
                <li><strong>Blood group:</strong> {summary.data.bloodGroup || 'not recorded'}</li>
                <li><strong>Allergies:</strong> {summary.data.allergies.length ? summary.data.allergies.map((x) => `${x.name} (${x.severity})`).join(', ') : 'none recorded'}</li>
                <li><strong>Conditions:</strong> {summary.data.conditions.length ? summary.data.conditions.map((x) => x.name).join(', ') : 'none recorded'}</li>
                <li className="text-muted mt-1">This access is recorded in the audit log.</li>
              </ul>)}
          </div></div>
          <div className="card"><div className="card-body">
            <h6 className="mb-3">Patient documents for this visit</h6>
            {docs.loading ? <Spinner small text="" /> : docs.data.length === 0 ? <p className="text-muted small mb-0">The patient has not attached any documents.</p> : (
              <ul className="list-group list-group-flush">{docs.data.map((d) => (
                <li key={d.id} className="list-group-item px-0 d-flex justify-content-between align-items-center">
                  <div><div className="fw-medium">{d.title}</div><div className="small text-muted">{d.originalName} · {d.sizeLabel}</div></div>
                  <button className="btn btn-sm btn-outline-primary" onClick={() => download(d)}><i className="bi bi-download" /></button></li>))}</ul>
            )}
          </div></div>
        </div>
        <div className="col-lg-7">
          <div className="card mb-4"><div className="card-body">
            <h6 className="mb-3">Update status</h6>
            <FormField as="textarea" rows="2" id="notes" label="Notes for the patient (saved with the status change)" value={currentNotes} maxLength="500" onChange={(e) => setNotes(e.target.value)} />
            <div className="d-flex gap-2 flex-wrap">
              {a.status === 'pending' && <><button className="btn btn-success" disabled={!!busy} onClick={() => setStatus('confirmed')}>Accept</button><button className="btn btn-outline-danger" disabled={!!busy} onClick={() => setStatus('rejected')}>Reject</button></>}
              {a.status === 'confirmed' && <><button className="btn btn-success" disabled={!!busy} onClick={() => setStatus('completed')}>Mark complete</button><button className="btn btn-outline-danger" disabled={!!busy} onClick={() => setStatus('cancelled')}>Cancel</button></>}
              {!['pending', 'confirmed'].includes(a.status) && <span className="text-muted">No further status changes are possible.</span>}
            </div>
            {a.notes && <p className="small text-muted mt-3 mb-0"><i className="bi bi-sticky me-1" />Saved note: {a.notes}</p>}
          </div></div>
          <div className="card"><div className="card-body">
            <h6 className="mb-3">Prescription</h6>
            {a.prescription ? <><PrescriptionView prescription={a.prescription} /><button className="btn btn-sm btn-outline-primary mt-2" onClick={() => appointmentService.downloadPrescription(a).catch((err) => toast.error(getErrorMessage(err)))}><i className="bi bi-file-earmark-pdf me-1" />Download signed PDF</button></> : !['confirmed', 'completed'].includes(a.status) ? <p className="text-muted mb-0">Accept the appointment to write a prescription.</p> : (
              <form onSubmit={submitRx} noValidate>
                {rxErrors.length > 0 && <div className="alert alert-danger py-2">{rxErrors.join('. ')}</div>}
                <FormField label="Diagnosis" id="diagnosis" value={rx.diagnosis} onChange={(e) => setRx({ ...rx, diagnosis: e.target.value })} />
                <label className="form-label fw-medium">Medicines</label>
                {rx.medicines.map((m, i) => (
                  <div className="row g-2 mb-2" key={i}>
                    <div className="col-5"><MedicineInput id={`med-${i}`} placeholder="Name (type to search)" aria-label={`Medicine ${i + 1} name`} value={m.name} onChange={(v) => updateMed(i, 'name', v)} onPick={(med) => !m.dosage && updateMed(i, 'dosage', med.defaultDosage)} /></div>
                    <div className="col-3"><input className="form-control" placeholder="Dosage" aria-label={`Medicine ${i + 1} dosage`} value={m.dosage} onChange={(e) => updateMed(i, 'dosage', e.target.value)} /></div>
                    <div className="col-3"><input className="form-control" placeholder="Duration" aria-label={`Medicine ${i + 1} duration`} value={m.duration} onChange={(e) => updateMed(i, 'duration', e.target.value)} /></div>
                    <div className="col-1">{rx.medicines.length > 1 && <button type="button" className="btn btn-outline-danger" aria-label="Remove medicine" onClick={() => setRx({ ...rx, medicines: rx.medicines.filter((_, idx) => idx !== i) })}>×</button>}</div>
                  </div>
                ))}
                <button type="button" className="btn btn-sm btn-outline-primary mb-3" onClick={() => setRx({ ...rx, medicines: [...rx.medicines, blank()] })}>+ Add medicine</button>
                <FormField label="Advice (optional)" id="advice" as="textarea" rows="2" value={rx.advice} onChange={(e) => setRx({ ...rx, advice: e.target.value })} />
                <button className="btn btn-primary" disabled={busy === 'rx'}>{busy === 'rx' ? 'Saving...' : 'Save prescription'}</button>
              </form>
            )}
          </div></div>
        </div>
      </div>
    </>
  );
}
