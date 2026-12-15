import { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import * as doctorService from '../services/doctorService';
import * as appointmentService from '../services/appointmentService';
import { getErrorMessage } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';
import { validateBooking } from '../utils/validators';
import { DAY_NAMES, formatTime, rupees, todayStr } from '../utils/format';
import Avatar from '../components/ui/Avatar';
import Spinner from '../components/ui/Spinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import FormField from '../components/ui/FormField';
import CheckoutModal from '../components/CheckoutModal';

export default function DoctorDetailPage() {
  const { id } = useParams();            // route parameter
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const doctor = useFetch(() => doctorService.get(id), [id]);
  const reviews = useFetch(() => doctorService.reviews(id, { limit: 5 }), [id]);
  const [date, setDate] = useState(todayStr());
  const slots = useFetch(() => doctorService.slots(id, date), [id, date]);
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('');
  const [mode, setMode] = useState('video');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState('');
  const [held, setHeld] = useState(null);       // appointment in HELD state => checkout modal

  useEffect(() => { setSlot(''); }, [date]);   // date changed: clear the selected slot

  const validate = () => {
    if (!user) { navigate('/login', { state: { from: location.pathname } }); return false; }
    const found = validateBooking({ slot, reason });
    setErrors(found);
    return Object.keys(found).length === 0;
  };

  // PAID flow: hold the slot, then open checkout
  const bookAndPay = async (e) => {
    e.preventDefault();
    if (!validate()) return;
    setSaving('pay');
    try { const r = await appointmentService.hold({ doctorId: id, date, slot, reason, mode }); setHeld(r.appointment); }
    catch (err) { toast.error(getErrorMessage(err)); slots.reload(); } finally { setSaving(''); }
  };
  // Pay-at-clinic flow: request stays pending until the doctor accepts
  const requestOnly = async () => {
    if (!validate()) return;
    setSaving('req');
    try { await appointmentService.book({ doctorId: id, date, slot, reason, mode }); toast.success('Appointment requested. The doctor will confirm it.'); navigate('/app/patient/appointments'); }
    catch (err) { toast.error(getErrorMessage(err)); slots.reload(); } finally { setSaving(''); }
  };

  if (doctor.loading) return <Spinner />;
  if (doctor.error) return <div className="container my-4"><ErrorAlert message={doctor.error} /><Link to="/doctors">← Back to doctors</Link></div>;
  const d = doctor.data;
  const days = (d.availableDays || []).map((n) => DAY_NAMES[n].slice(0, 3)).join(', ');
  const notPatient = user && user.role !== 'patient';

  return (
    <div className="container my-4">
      <Link to="/doctors"><i className="bi bi-arrow-left me-1" />Back to doctors</Link>
      <div className="row g-4 mt-1">
        <div className="col-lg-5">
          <div className="card mb-4"><div className="card-body">
            <div className="d-flex align-items-center gap-3 mb-3"><Avatar name={d.user.name} src={d.user.avatar} size={76} />
              <div><h4 className="mb-1">{d.user.name}</h4><span className="badge bg-info-subtle text-info-emphasis">{d.specialization}</span>{d.qualifications && <div className="small text-muted mt-1">{d.qualifications}</div>}</div></div>
            <p>{d.bio || 'Experienced specialist.'}</p>
            <ul className="list-unstyled mb-0">
              <li className="mb-1"><i className="bi bi-hospital me-2 text-primary" />{d.hospital}{d.city && `, ${d.city}`}</li>
              <li className="mb-1"><i className="bi bi-mortarboard me-2 text-primary" />{d.experience} years experience</li>
              {d.languages?.length > 0 && <li className="mb-1"><i className="bi bi-translate me-2 text-primary" />{d.languages.join(', ')}</li>}
              {d.regNumber && <li className="mb-1"><i className="bi bi-patch-check me-2 text-primary" />Reg. no. {d.regNumber}</li>}
              <li className="mb-1"><i className="bi bi-star-fill me-2 text-warning" />{d.rating} rating {d.ratingCount > 0 && `(${d.ratingCount} reviews)`}</li>
              <li className="mb-1"><i className="bi bi-cash-coin me-2 text-primary" />Consultation fee {rupees(d.fee)}</li>
              <li><i className="bi bi-calendar3 me-2 text-primary" />Available: {days || 'Not set'} <span className="text-muted small">({d.timezone})</span></li>
            </ul>
          </div></div>
          <div className="card"><div className="card-body">
            <h6 className="mb-3">Patient reviews</h6>
            {reviews.loading ? <Spinner small text="" /> : reviews.data?.reviews.length === 0 ? <p className="text-muted small mb-0">No reviews yet.</p> : reviews.data.reviews.map((r) => (
              <div className="mb-3" key={r.id}><div className="text-warning small">{'★'.repeat(r.stars)}{'☆'.repeat(5 - r.stars)} <span className="text-muted ms-1">{r.patient}</span></div>{r.comment && <div className="small">{r.comment}</div>}</div>))}
          </div></div>
        </div>
        <div className="col-lg-7"><div className="card"><div className="card-body">
          <h5 className="mb-3">Book an appointment</h5>
          {notPatient ? <div className="alert alert-info mb-0">Only patient accounts can book appointments. Please login as a patient.</div> : (
            <form onSubmit={bookAndPay} noValidate>
              <FormField label="Choose date" id="date" type="date" min={todayStr()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              <label className="form-label fw-medium">Available slots <span className="text-muted small fw-normal">({d.slotMins || 30} min each)</span></label>
              {slots.loading ? <Spinner text="Loading slots..." small /> : slots.error ? <ErrorAlert message={slots.error} onRetry={slots.reload} /> : slots.data.onLeave ? (
                <p className="text-muted">The doctor is on leave on this day.</p>
              ) : !slots.data.available ? (
                <p className="text-muted">Doctor is not available on this day. Please choose another date.</p>
              ) : (
                <div className="d-flex flex-wrap gap-2 mb-1">
                  {slots.data.slots.map((s) => (
                    <button type="button" key={s.time} disabled={s.booked || s.past} onClick={() => setSlot(s.time)}
                      className={`btn btn-sm slot-btn ${slot === s.time ? 'btn-primary' : 'btn-outline-primary'}`}>
                      {formatTime(s.time)}{s.held ? ' (held)' : s.booked && ' (booked)'}
                    </button>
                  ))}
                </div>
              )}
              {errors.slot && <div className="text-danger small mb-2">{errors.slot}</div>}
              <div className="btn-group mt-3 mb-3 w-100" role="group" aria-label="Consultation type">
                <button type="button" className={`btn ${mode === 'video' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setMode('video')}><i className="bi bi-camera-video me-1" />Video consult</button>
                <button type="button" className={`btn ${mode === 'in-person' ? 'btn-primary' : 'btn-outline-primary'}`} onClick={() => setMode('in-person')}><i className="bi bi-hospital me-1" />In person</button>
              </div>
              <FormField label="Reason for visit" id="reason" as="textarea" rows="3" maxLength="300" value={reason} error={errors.reason}
                onChange={(e) => setReason(e.target.value)} placeholder="Briefly describe your problem" hint="Your reason is stored encrypted." />
              <div className="d-flex flex-wrap gap-2">
                <button className="btn btn-primary" disabled={!!saving}>{saving === 'pay' ? 'Reserving...' : user ? `Book & pay ${rupees(d.fee)}` : 'Login to Book'}</button>
                {user && <button type="button" className="btn btn-outline-secondary" disabled={!!saving} onClick={requestOnly}>{saving === 'req' ? 'Sending...' : 'Request (pay at clinic)'}</button>}
              </div>
            </form>
          )}
        </div></div></div>
      </div>
      {held && <CheckoutModal appointment={{ ...held, doctor: held.doctor || { user: d.user, specialization: d.specialization } }}
        onClose={() => { setHeld(null); slots.reload(); }}
        onExpired={() => { toast.error('Your slot hold expired. Please choose the slot again.'); setHeld(null); slots.reload(); }}
        onPaid={() => { setHeld(null); toast.success('Payment verified. Your appointment is confirmed!'); navigate('/app/patient/appointments'); }} />}
    </div>
  );
}
