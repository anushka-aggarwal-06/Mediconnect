import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { validateRegister } from '../utils/validators';
import FormField from '../components/ui/FormField';

export default function RegisterPage() {
  const { register } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const [form, setForm] = useState({ name: '', email: '', phone: '', password: '', confirm: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const submit = async (e) => {
    e.preventDefault();
    const found = validateRegister(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true); setError('');
    try {
      const { confirm, ...payload } = form;          // confirm password backend ko nahi bhejte
      await register(payload);
      toast.success('Account created. Welcome to MediConnect!');
      navigate('/app', { replace: true });
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="container my-5 auth-card">
      <div className="card"><div className="card-body p-4">
        <h3 className="mb-1">Create patient account</h3><p className="text-muted">Book appointments and keep your records in one place</p>
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          <FormField label="Full name" id="name" name="name" value={form.name} onChange={change} error={errors.name} />
          <FormField label="Email" id="email" name="email" type="email" value={form.email} onChange={change} error={errors.email} />
          <FormField label="Phone (optional)" id="phone" name="phone" value={form.phone} onChange={change} error={errors.phone} hint="10 digits" />
          <FormField label="Password" id="password" name="password" type="password" value={form.password} onChange={change} error={errors.password} />
          <FormField label="Confirm password" id="confirm" name="confirm" type="password" value={form.confirm} onChange={change} error={errors.confirm} />
          <button className="btn btn-primary w-100" disabled={busy}>{busy ? 'Creating account...' : 'Register'}</button>
        </form>
        <p className="mt-3 mb-0 small">Already registered? <Link to="/login">Login</Link></p>
      </div></div>
    </div>
  );
}
