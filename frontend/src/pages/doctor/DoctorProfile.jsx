import { useEffect, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import * as doctorService from '../../services/doctorService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import FormField from '../../components/ui/FormField';
import Spinner from '../../components/ui/Spinner';
import ProfilePage from '../ProfilePage';

function ProfessionalForm() {
  const toast = useToast();
  const { data, loading } = useFetch(() => doctorService.myProfile(), []);
  const [form, setForm] = useState({ specialization: '', hospital: '', experience: '', fee: '', bio: '', qualifications: '', regNumber: '', city: '', languages: '' });
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);
  useEffect(() => { if (data) setForm({ specialization: data.specialization, hospital: data.hospital, experience: data.experience, fee: data.fee, bio: data.bio || '', qualifications: data.qualifications || '', regNumber: data.regNumber || '', city: data.city || '', languages: (data.languages || []).join(', ') }); }, [data]);

  const submit = async (e) => {
    e.preventDefault();
    const found = {};
    if (!form.specialization.trim()) found.specialization = 'Required';
    if (!form.hospital.trim()) found.hospital = 'Required';
    if (form.fee === '' || Number(form.fee) < 0) found.fee = 'Enter a valid fee';
    if (form.experience === '' || Number(form.experience) < 0 || Number(form.experience) > 60) found.experience = '0-60 years';
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try { await doctorService.updateMyProfile({ ...form, fee: Number(form.fee), experience: Number(form.experience) }); toast.success('Professional details updated.'); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  if (loading) return <Spinner small />;
  return (
    <div className="card mb-4"><div className="card-body">
      <h5 className="mb-3">Professional details</h5>
      <form onSubmit={submit} noValidate><div className="row">
        <div className="col-md-6"><FormField label="Specialization" id="d-spec" value={form.specialization} error={errors.specialization} onChange={set('specialization')} /></div>
        <div className="col-md-6"><FormField label="Hospital / clinic" id="d-hosp" value={form.hospital} error={errors.hospital} onChange={set('hospital')} /></div>
        <div className="col-md-6"><FormField label="Experience (years)" id="d-exp" type="number" min="0" max="60" value={form.experience} error={errors.experience} onChange={set('experience')} /></div>
        <div className="col-md-6"><FormField label="Consultation fee (₹)" id="d-fee" type="number" min="0" value={form.fee} error={errors.fee} onChange={set('fee')} /></div>
        <div className="col-md-6"><FormField label="Qualifications" id="d-qual" value={form.qualifications} onChange={set('qualifications')} placeholder="MBBS, MD" /></div>
        <div className="col-md-6"><FormField label="Medical council reg. number" id="d-reg" value={form.regNumber} onChange={set('regNumber')} hint="Printed on your signed prescriptions" /></div>
        <div className="col-md-6"><FormField label="City" id="d-city" value={form.city} onChange={set('city')} /></div>
        <div className="col-md-6"><FormField label="Languages" id="d-lang" value={form.languages} onChange={set('languages')} hint="Comma separated, e.g. English, Hindi" /></div>
      </div>
        <FormField label="About you" id="d-bio" as="textarea" rows="3" maxLength="500" value={form.bio} onChange={set('bio')} hint="Shown on your public profile (max 500 characters)" />
        <button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : 'Save professional details'}</button>
      </form>
    </div></div>
  );
}

export default function DoctorProfile() { return <ProfilePage extra={<ProfessionalForm />} />; }
