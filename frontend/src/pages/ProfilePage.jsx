import { useRef, useState } from 'react';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import * as authService from '../services/authService';
import { getErrorMessage } from '../services/api';
import { validatePasswordChange, validateProfile } from '../utils/validators';
import PageHeader from '../components/ui/PageHeader';
import FormField from '../components/ui/FormField';
import Avatar from '../components/ui/Avatar';

// Teeno roles ke liye common profile page. `extra` me role-specific form (jaise doctor professional details) aa sakta hai.
export default function ProfilePage({ extra }) {
  const { user, setUser } = useAuth();
  const toast = useToast();
  const fileRef = useRef(null);
  const [form, setForm] = useState({ name: user.name, phone: user.phone || '' });
  const [errors, setErrors] = useState({});
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '', confirm: '' });
  const [pwErrors, setPwErrors] = useState({});
  const [busy, setBusy] = useState('');

  const saveProfile = async (e) => {
    e.preventDefault();
    const found = validateProfile(form); setErrors(found);
    if (Object.keys(found).length) return;
    setBusy('profile');
    try { const res = await authService.updateProfile(form); setUser(res.user); toast.success('Profile updated.'); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(''); }
  };
  const changePw = async (e) => {
    e.preventDefault();
    const found = validatePasswordChange(pw); setPwErrors(found);
    if (Object.keys(found).length) return;
    setBusy('pw');
    try { await authService.changePassword({ currentPassword: pw.currentPassword, newPassword: pw.newPassword }); toast.success('Password changed.'); setPw({ currentPassword: '', newPassword: '', confirm: '' }); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(''); }
  };
  const onAvatar = async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return toast.error('Please choose a JPG, PNG or WEBP image.');
    if (file.size > 2 * 1024 * 1024) return toast.error('Image must be under 2 MB.');
    setBusy('avatar');
    try { const res = await authService.uploadAvatar(file); setUser(res.user); toast.success('Profile photo updated.'); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(''); if (fileRef.current) fileRef.current.value = ''; }
  };

  return (
    <>
      <PageHeader title="Profile & Settings" subtitle={user.email} />
      {extra}
      <div className="row g-4">
        <div className="col-lg-6"><div className="card h-100"><div className="card-body">
          <h5 className="mb-3">Account details</h5>
          <div className="d-flex align-items-center gap-3 mb-3"><Avatar name={user.name} src={user.avatar} size={72} />
            <div><label className="btn btn-outline-primary btn-sm mb-1"><i className="bi bi-camera me-1" />{busy === 'avatar' ? 'Uploading...' : 'Change photo'}
              <input ref={fileRef} type="file" hidden accept="image/png,image/jpeg,image/webp" onChange={onAvatar} aria-label="Upload profile photo" /></label><div className="small text-muted">JPG, PNG or WEBP, max 2 MB</div></div></div>
          <form onSubmit={saveProfile} noValidate>
            <FormField label="Full name" id="p-name" value={form.name} error={errors.name} onChange={(e) => setForm({ ...form, name: e.target.value })} />
            <FormField label="Phone" id="p-phone" value={form.phone} error={errors.phone} hint="10 digits" onChange={(e) => setForm({ ...form, phone: e.target.value })} />
            <button className="btn btn-primary" disabled={busy === 'profile'}>{busy === 'profile' ? 'Saving...' : 'Save changes'}</button>
          </form>
        </div></div></div>
        <div className="col-lg-6"><div className="card h-100"><div className="card-body">
          <h5 className="mb-3">Change password</h5>
          <form onSubmit={changePw} noValidate>
            <FormField label="Current password" id="pw-cur" type="password" value={pw.currentPassword} error={pwErrors.currentPassword} onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} />
            <FormField label="New password" id="pw-new" type="password" value={pw.newPassword} error={pwErrors.newPassword} onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} />
            <FormField label="Confirm new password" id="pw-conf" type="password" value={pw.confirm} error={pwErrors.confirm} onChange={(e) => setPw({ ...pw, confirm: e.target.value })} />
            <button className="btn btn-primary" disabled={busy === 'pw'}>{busy === 'pw' ? 'Updating...' : 'Update password'}</button>
          </form>
        </div></div></div>
      </div>
    </>
  );
}
