import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { getErrorMessage } from '../services/api';
import { validateLogin } from '../utils/validators';
import FormField from '../components/ui/FormField';

const DEMOS = [['Patient', 'patient@mediconnect.demo'], ['Doctor', 'dr.sharma@mediconnect.demo'], ['Admin', 'admin@mediconnect.demo']];

export default function LoginPage() {
  const { login } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();
  const [form, setForm] = useState({ email: '', password: '' });
  const [errors, setErrors] = useState({});
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const change = (e) => setForm({ ...form, [e.target.name]: e.target.value });  // controlled inputs
  const submit = async (e) => {
    e.preventDefault();
    const found = validateLogin(form);
    setErrors(found);
    if (Object.keys(found).length) return;
    setBusy(true); setError('');
    try {
      const user = await login(form.email, form.password);
      toast.success(`Welcome back, ${user.name}!`);
      navigate(location.state?.from || '/app', { replace: true });
    } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <div className="container my-5 auth-card">
      <div className="card"><div className="card-body p-4">
        <h3 className="mb-1">Welcome back</h3><p className="text-muted">Login to your MediConnect account</p>
        {error && <div className="alert alert-danger py-2" role="alert">{error}</div>}
        <form onSubmit={submit} noValidate>
          <FormField label="Email" id="email" name="email" type="email" value={form.email} onChange={change} error={errors.email} autoComplete="email" />
          <FormField label="Password" id="password" name="password" type="password" value={form.password} onChange={change} error={errors.password} autoComplete="current-password" />
          <button className="btn btn-primary w-100" disabled={busy}>{busy ? 'Logging in...' : 'Login'}</button>
        </form>
        <p className="mt-3 mb-2 small">New here? <Link to="/register">Create a patient account</Link></p>
        <div className="border-top pt-3 small text-muted">Demo accounts (password <code>Demo@123</code>):
          <div className="mt-2 d-flex gap-2 flex-wrap">{DEMOS.map(([label, email]) => (
            <button key={label} type="button" className="btn btn-outline-secondary btn-sm" onClick={() => setForm({ email, password: 'Demo@123' })}>Fill {label}</button>))}</div>
        </div>
      </div></div>
    </div>
  );
}
