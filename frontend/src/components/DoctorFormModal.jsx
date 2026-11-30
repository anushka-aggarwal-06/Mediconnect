import { useEffect, useState } from 'react';
import * as doctorService from '../services/doctorService';
import { getErrorMessage } from '../services/api';
import { useToast } from '../context/ToastContext';
import { validateDoctorForm } from '../utils/validators';
import Modal from './ui/Modal';
import FormField from './ui/FormField';

const empty = { name: '', email: '', password: '', specialization: '', hospital: '', experience: '', fee: '', bio: '', isActive: true };

// Admin: doctor add / edit form (modal). doctor=null => naya doctor banega.
export default function DoctorFormModal({ show, doctor, onClose, onSaved }) {
  const toast = useToast();
  const isEdit = !!doctor;
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!show) return;
    setErrors({});
    setForm(doctor ? { ...empty, name: doctor.user.name, specialization: doctor.specialization, hospital: doctor.hospital, experience: doctor.experience, fee: doctor.fee, bio: doctor.bio || '', isActive: doctor.isActive } : empty);
  }, [show, doctor]);

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const found = validateDoctorForm(form, isEdit);
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    const body = { name: form.name, specialization: form.specialization, hospital: form.hospital, experience: Number(form.experience), fee: Number(form.fee), bio: form.bio };
    try {
      if (isEdit) await doctorService.update(doctor.id, { ...body, isActive: form.isActive });
      else await doctorService.create({ ...body, email: form.email, password: form.password });
      toast.success(isEdit ? 'Doctor updated.' : 'Doctor created. They can login with the email and password you set.');
      onSaved();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };

  return (
    <Modal show={show} onClose={onClose} size="modal-lg" title={isEdit ? 'Edit doctor' : 'Add doctor'}>
      <form onSubmit={submit} noValidate><div className="row">
        <div className="col-md-6"><FormField label="Full name" id="f-name" value={form.name} error={errors.name} onChange={set('name')} /></div>
        {!isEdit && <div className="col-md-6"><FormField label="Email (login)" id="f-email" type="email" value={form.email} error={errors.email} onChange={set('email')} /></div>}
        {!isEdit && <div className="col-md-6"><FormField label="Initial password" id="f-pass" type="password" value={form.password} error={errors.password} onChange={set('password')} hint="Min 6 characters" /></div>}
        <div className="col-md-6"><FormField label="Specialization" id="f-spec" value={form.specialization} error={errors.specialization} onChange={set('specialization')} /></div>
        <div className="col-md-6"><FormField label="Hospital / clinic" id="f-hosp" value={form.hospital} error={errors.hospital} onChange={set('hospital')} /></div>
        <div className="col-md-3"><FormField label="Experience (yrs)" id="f-exp" type="number" min="0" max="60" value={form.experience} error={errors.experience} onChange={set('experience')} /></div>
        <div className="col-md-3"><FormField label="Fee (₹)" id="f-fee" type="number" min="0" value={form.fee} error={errors.fee} onChange={set('fee')} /></div>
        <div className="col-12"><FormField label="Bio" id="f-bio" as="textarea" rows="2" maxLength="500" value={form.bio} onChange={set('bio')} /></div>
      </div>
        {isEdit && <div className="form-check form-switch mb-3"><input className="form-check-input" type="checkbox" id="f-active" checked={form.isActive} onChange={set('isActive')} /><label className="form-check-label" htmlFor="f-active">Active (visible to patients)</label></div>}
        <div className="d-flex justify-content-end gap-2"><button type="button" className="btn btn-light" onClick={onClose}>Cancel</button><button className="btn btn-primary" disabled={saving}>{saving ? 'Saving...' : isEdit ? 'Save changes' : 'Create doctor'}</button></div>
      </form>
    </Modal>
  );
}
