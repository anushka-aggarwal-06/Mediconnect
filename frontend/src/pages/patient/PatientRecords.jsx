import { useEffect, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import * as recordService from '../../services/recordService';
import * as documentService from '../../services/documentService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { formatDateTime } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import FormField from '../../components/ui/FormField';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';

const GROUPS = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'];
const ICON = { visit: 'bi-calendar-check', prescription: 'bi-prescription2', document: 'bi-file-earmark-medical' };

// HEALTH RECORD VAULT: allergies, conditions, history (encrypted in the database) + a timeline of visits, prescriptions and documents.
export default function PatientRecords() {
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(() => recordService.me(), []);
  const [form, setForm] = useState(null);
  const [saving, setSaving] = useState(false);
  const [errors, setErrors] = useState([]);

  useEffect(() => { if (data) { const r = data.record; setForm({ bloodGroup: r.bloodGroup || '', allergies: r.allergies || [], conditions: r.conditions || [], history: r.history || '', emergencyContact: r.emergencyContact || { name: '', phone: '' } }); } }, [data]);

  const save = async (e) => {
    e.preventDefault();
    const found = [];
    if (form.emergencyContact.phone && !/^\d{10}$/.test(form.emergencyContact.phone)) found.push('Emergency phone must be 10 digits');
    if (form.history.length > 2000) found.push('History must be under 2000 characters');
    setErrors(found);
    if (found.length) return;
    setSaving(true);
    try { await recordService.update(form); toast.success('Health record saved (encrypted).'); reload(); } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };
  const setList = (key, i, patch) => setForm({ ...form, [key]: form[key].map((x, idx) => (idx === i ? { ...x, ...patch } : x)) });
  const download = async (t) => { try { await documentService.download({ id: t.documentId, originalName: t.title }); } catch (err) { toast.error(getErrorMessage(err)); } };

  if (loading || !form) return error ? <ErrorAlert message={error} onRetry={reload} /> : <Spinner />;
  return (
    <>
      <PageHeader title="Health record vault" subtitle="Only you (and your treating doctor during an appointment) can see this. Every access is logged." />
      <div className="row g-4">
        <div className="col-lg-6"><form className="card" onSubmit={save} noValidate><div className="card-body">
          <h5 className="mb-3"><i className="bi bi-shield-lock me-2 text-primary" />My medical profile</h5>
          {errors.length > 0 && <div className="alert alert-danger py-2">{errors.join('. ')}</div>}
          <FormField as="select" label="Blood group" id="bg" value={form.bloodGroup} onChange={(e) => setForm({ ...form, bloodGroup: e.target.value })}>{GROUPS.map((g) => <option key={g} value={g}>{g || 'Not set'}</option>)}</FormField>
          <label className="form-label fw-medium">Allergies</label>
          {form.allergies.map((a, i) => (
            <div className="row g-2 mb-2" key={i}>
              <div className="col-6"><input className="form-control" aria-label={`Allergy ${i + 1}`} placeholder="e.g. Penicillin" value={a.name} onChange={(e) => setList('allergies', i, { name: e.target.value })} /></div>
              <div className="col-4"><select className="form-select" aria-label={`Severity ${i + 1}`} value={a.severity} onChange={(e) => setList('allergies', i, { severity: e.target.value })}><option>mild</option><option>moderate</option><option>severe</option></select></div>
              <div className="col-2"><button type="button" className="btn btn-outline-danger" aria-label="Remove allergy" onClick={() => setForm({ ...form, allergies: form.allergies.filter((_, idx) => idx !== i) })}>×</button></div>
            </div>))}
          <button type="button" className="btn btn-sm btn-outline-primary mb-3" onClick={() => setForm({ ...form, allergies: [...form.allergies, { name: '', severity: 'mild' }] })}>+ Add allergy</button>
          <label className="form-label fw-medium d-block">Conditions</label>
          {form.conditions.map((c, i) => (
            <div className="row g-2 mb-2" key={i}>
              <div className="col-7"><input className="form-control" aria-label={`Condition ${i + 1}`} placeholder="e.g. Diabetes" value={c.name} onChange={(e) => setList('conditions', i, { name: e.target.value })} /></div>
              <div className="col-3"><input className="form-control" aria-label={`Since ${i + 1}`} placeholder="Since" value={c.since} onChange={(e) => setList('conditions', i, { since: e.target.value })} /></div>
              <div className="col-2"><button type="button" className="btn btn-outline-danger" aria-label="Remove condition" onClick={() => setForm({ ...form, conditions: form.conditions.filter((_, idx) => idx !== i) })}>×</button></div>
            </div>))}
          <button type="button" className="btn btn-sm btn-outline-primary mb-3" onClick={() => setForm({ ...form, conditions: [...form.conditions, { name: '', since: '' }] })}>+ Add condition</button>
          <FormField as="textarea" rows="3" label="Medical history" id="hist" maxLength="2000" value={form.history} onChange={(e) => setForm({ ...form, history: e.target.value })} />
          <div className="row"><div className="col-md-6"><FormField label="Emergency contact" id="ec-n" value={form.emergencyContact.name} onChange={(e) => setForm({ ...form, emergencyContact: { ...form.emergencyContact, name: e.target.value } })} /></div>
            <div className="col-md-6"><FormField label="Emergency phone" id="ec-p" value={form.emergencyContact.phone} onChange={(e) => setForm({ ...form, emergencyContact: { ...form.emergencyContact, phone: e.target.value } })} /></div></div>
          <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save record'}</button>
        </div></form></div>
        <div className="col-lg-6"><div className="card"><div className="card-body">
          <h5 className="mb-3"><i className="bi bi-clock-history me-2 text-primary" />History timeline</h5>
          {data.timeline.length === 0 ? <p className="text-muted mb-0">Visits, prescriptions and uploaded reports will appear here.</p> : (
            <div className="timeline">{data.timeline.map((t, i) => (
              <div className="timeline-item" key={i}><div className="small text-muted">{formatDateTime(t.at)}</div>
                <div className="fw-medium"><i className={`bi ${ICON[t.type]} me-2 text-primary`} />{t.title}</div><div className="small text-muted">{t.detail}</div>
                {t.type === 'document' && <button className="btn btn-link btn-sm p-0" onClick={() => download(t)}>Download</button>}</div>))}</div>)}
        </div></div></div>
      </div>
    </>
  );
}
