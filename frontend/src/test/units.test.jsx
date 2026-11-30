// FRONTEND TESTS (Vitest + React Testing Library). Run: npm test
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { validateLogin, validateRegister, validateBooking, validateDocument, validateDoctorForm } from '../utils/validators';
import { formatTime, rupees } from '../utils/format';
import { getErrorMessage } from '../services/api';
import { authReducer } from '../context/AuthContext';
import Pagination from '../components/ui/Pagination';
import StatusBadge from '../components/ui/StatusBadge';
import DoctorCard from '../components/DoctorCard';
import FormField from '../components/ui/FormField';
import ConfirmModal from '../components/ui/ConfirmModal';
import { ProtectedRoute, RoleGuard } from '../routes/ProtectedRoute';
import * as AuthModule from '../context/AuthContext';

describe('validators', () => {
  test('login and register rules', () => {
    expect(validateLogin({ email: 'bad', password: '' })).toEqual({ email: 'Enter a valid email', password: 'Password is required' });
    expect(validateLogin({ email: 'a@b.co', password: 'x' })).toEqual({});
    const e = validateRegister({ name: 'A', email: 'x', phone: '12', password: '123', confirm: '1' });
    expect(Object.keys(e).sort()).toEqual(['confirm', 'email', 'name', 'password', 'phone']);
    expect(validateRegister({ name: 'Asha Rao', email: 'a@b.co', phone: '', password: 'secret1', confirm: 'secret1' })).toEqual({});
  });
  test('booking, document and doctor form rules', () => {
    expect(validateBooking({ slot: '', reason: 'hi' })).toHaveProperty('slot');
    expect(validateBooking({ slot: '10:00', reason: 'Chest pain' })).toEqual({});
    expect(validateDocument({ title: 'Report', file: { type: 'text/plain', size: 10 } })).toHaveProperty('file');
    expect(validateDocument({ title: 'Report', file: { type: 'application/pdf', size: 6 * 1024 * 1024 } }).file).toMatch(/under 5 MB/);
    expect(validateDocument({ title: 'Report', file: { type: 'application/pdf', size: 1000 } })).toEqual({});
    expect(Object.keys(validateDoctorForm({ name: 'ab', email: 'x', password: '1', specialization: '', hospital: '', fee: '', experience: '99' }, false)).length).toBe(7);
    expect(validateDoctorForm({ name: 'Dr Test', specialization: 'ENT', hospital: 'H', fee: '300', experience: '5' }, true)).toEqual({});
  });
  test('format helpers', () => { expect(formatTime('14:30')).toBe('2:30 PM'); expect(formatTime('09:00')).toBe('9:00 AM'); expect(rupees(1500)).toBe('₹1,500'); });
});

describe('authReducer (useReducer logic)', () => {
  test('session, update and logout actions', () => {
    const s0 = { user: null, doctorProfile: null, ready: false };
    const s1 = authReducer(s0, { type: 'SET_SESSION', user: { name: 'A', role: 'patient' } });
    expect(s1).toMatchObject({ ready: true, user: { name: 'A' } });
    expect(authReducer(s1, { type: 'UPDATE_USER', user: { name: 'B' } }).user.name).toBe('B');
    expect(authReducer(s1, { type: 'LOGOUT' })).toEqual({ user: null, doctorProfile: null, ready: true });
    expect(authReducer(s1, { type: 'UNKNOWN' })).toBe(s1);
  });
});

describe('components', () => {
  test('Pagination shows pages and calls onPage', () => {
    const onPage = vi.fn();
    render(<Pagination pagination={{ page: 2, pages: 4, total: 31 }} onPage={onPage} />);
    expect(screen.getByText(/Page 2 of 4/)).toBeInTheDocument();
    fireEvent.click(screen.getByText('Next')); expect(onPage).toHaveBeenCalledWith(3);
    fireEvent.click(screen.getByText('Previous')); expect(onPage).toHaveBeenCalledWith(1);
    fireEvent.click(screen.getByLabelText('Page 4')); expect(onPage).toHaveBeenCalledWith(4);
  });
  test('Pagination hides when there is a single page', () => {
    render(<Pagination pagination={{ page: 1, pages: 1, total: 3 }} onPage={() => {}} />);
    expect(screen.queryByText('Next')).toBeNull(); expect(screen.getByText('3 results')).toBeInTheDocument();
  });
  test('StatusBadge', () => { render(<StatusBadge status="confirmed" />); expect(screen.getByText('confirmed')).toHaveClass('bg-primary'); });
  test('DoctorCard renders props and links to the booking page', () => {
    const doctor = { id: 'd1', user: { name: 'Dr. Aarav Sharma' }, specialization: 'Cardiologist', bio: 'Heart care', hospital: 'Heart Clinic', experience: 15, rating: 4.8, fee: 800 };
    render(<MemoryRouter><DoctorCard doctor={doctor} /></MemoryRouter>);
    expect(screen.getByText('Dr. Aarav Sharma')).toBeInTheDocument(); expect(screen.getByText('₹800')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /book appointment/i })).toHaveAttribute('href', '/doctors/d1');
  });
  test('FormField shows label, hint and error', () => {
    const { rerender } = render(<FormField label="Email" id="e" hint="We never share it" value="" onChange={() => {}} />);
    expect(screen.getByLabelText('Email')).toBeInTheDocument(); expect(screen.getByText('We never share it')).toBeInTheDocument();
    rerender(<FormField label="Email" id="e" error="Enter a valid email" value="" onChange={() => {}} />);
    expect(screen.getByText('Enter a valid email')).toBeInTheDocument(); expect(screen.getByLabelText('Email')).toHaveClass('is-invalid');
  });
  test('ConfirmModal conditional rendering and callbacks', () => {
    const onConfirm = vi.fn(); const onCancel = vi.fn();
    const { rerender } = render(<ConfirmModal show={false} message="m" onConfirm={onConfirm} onCancel={onCancel} />);
    expect(screen.queryByText('m')).toBeNull();
    rerender(<ConfirmModal show message="Really cancel?" confirmText="Yes" onConfirm={onConfirm} onCancel={onCancel} />);
    fireEvent.click(screen.getByText('Yes')); expect(onConfirm).toHaveBeenCalled();
    fireEvent.click(screen.getByText('Cancel')); expect(onCancel).toHaveBeenCalled();
  });
});

describe('route guards', () => {
  const wrap = (auth, path, el) => {
    vi.spyOn(AuthModule, 'useAuth').mockReturnValue(auth);
    return render(<MemoryRouter initialEntries={[path]}><Routes>{el}<Route path="/login" element={<div>LOGIN PAGE</div>} /><Route path="/app/doctor" element={<div>DOCTOR HOME</div>} /></Routes></MemoryRouter>);
  };
  afterEach(() => vi.restoreAllMocks());
  test('ProtectedRoute redirects anonymous users to /login', () => {
    wrap({ user: null, ready: true }, '/secret', <Route path="/secret" element={<ProtectedRoute><div>SECRET</div></ProtectedRoute>} />);
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
  });
  test('ProtectedRoute shows content for a logged in user', () => {
    wrap({ user: { role: 'patient' }, ready: true }, '/secret', <Route path="/secret" element={<ProtectedRoute><div>SECRET</div></ProtectedRoute>} />);
    expect(screen.getByText('SECRET')).toBeInTheDocument();
  });
  test('RoleGuard sends a wrong role to its own dashboard', () => {
    wrap({ user: { role: 'doctor' }, ready: true }, '/app/admin', <Route path="/app/admin" element={<RoleGuard role="admin" />}><Route index element={<div>ADMIN ONLY</div>} /></Route>);
    expect(screen.getByText('DOCTOR HOME')).toBeInTheDocument(); expect(screen.queryByText('ADMIN ONLY')).toBeNull();
  });
});

describe('getErrorMessage (API error text)', () => {
  test('no response at all (network error) explains the backend is unreachable', () => {
    expect(getErrorMessage({})).toMatch(/Cannot reach the server/);
  });
  test('empty 500 from the Vite proxy (backend stopped) is NOT shown as a vague message', () => {
    expect(getErrorMessage({ response: { status: 500, data: '' } })).toMatch(/Cannot reach the server/);
    expect(getErrorMessage({ response: { status: 502, data: undefined } })).toMatch(/npm start/);
  });
  test('real API errors keep their own message and field errors', () => {
    expect(getErrorMessage({ response: { status: 409, data: { message: 'Email already registered' } } })).toBe('Email already registered');
    expect(getErrorMessage({ response: { status: 400, data: { message: 'Validation failed', errors: ['A', 'B'] } } })).toBe('Validation failed: A, B');
    expect(getErrorMessage({ response: { status: 500, data: { message: 'Something went wrong on the server' } } })).toBe('Something went wrong on the server');
  });
});
