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

export default function DoctorDetailPage() {
  const { id } = useParams();            // route parameter
  const { user } = useAuth();
  const toast = useToast();
  const navigate = useNavigate();
  const location = useLocation();

  const doctor = useFetch(() => doctorService.get(id), [id]);
  const [date, setDate] = useState(todayStr());
  const slots = useFetch(() => doctorService.slots(id, date), [id, date]);
  const [slot, setSlot] = useState('');
  const [reason, setReason] = useState('');
  const [errors, setErrors] = useState({});
  const [saving, setSaving] = useState(false);

  useEffect(() => { setSlot(''); }, [date]);   // date badli to selected slot hata do

  const handleBook = async (e) => {
    e.preventDefault();
    if (!user) return navigate('/login', { state: { from: location.pathname } });
    const found = validateBooking({ slot, reason });
    setErrors(found);
    if (Object.keys(found).length) return;
    setSaving(true);
    try {
      await appointmentService.book({ doctorId: id, date, slot, reason });
      toast.success('Appointment requested. The doctor will confirm it.');
      navigate('/app/patient/appointments');
    } catch (err) {
      toast.error(getErrorMessage(err));
      slots.reload();           // 409 ke baad fresh slots dikhao
    } finally { setSaving(false); }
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
        <div className="col-lg-5"><div className="card"><div className="card-body">
          <div className="d-flex align-items-center gap-3 mb-3"><Avatar name={d.user.name} src={d.user.avatar} size={76} />
            <div><h4 className="mb-1">{d.user.name}</h4><span className="badge bg-info-subtle text-info-emphasis">{d.specialization}</span></div></div>
          <p>{d.bio || 'Experienced specialist.'}</p>
          <ul className="list-unstyled mb-0">
            <li className="mb-1"><i className="bi bi-hospital me-2 text-primary" />{d.hospital}</li>
            <li className="mb-1"><i className="bi bi-mortarboard me-2 text-primary" />{d.experience} years experience</li>
            <li className="mb-1"><i className="bi bi-star-fill me-2 text-warning" />{d.rating} rating</li>
            <li className="mb-1"><i className="bi bi-cash-coin me-2 text-primary" />Consultation fee {rupees(d.fee)}</li>
            <li><i className="bi bi-calendar3 me-2 text-primary" />Available: {days || 'Not set'}</li>
          </ul>
        </div></div></div>
        <div className="col-lg-7"><div className="card"><div className="card-body">
          <h5 className="mb-3">Book an appointment</h5>
          {notPatient ? <div className="alert alert-info mb-0">Only patient accounts can book appointments. Please login as a patient.</div> : (
            <form onSubmit={handleBook} noValidate>
              <FormField label="Choose date" id="date" type="date" min={todayStr()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
              <label className="form-label fw-medium">Available slots</label>
              {slots.loading ? <Spinner text="Loading slots..." small /> : slots.error ? <ErrorAlert message={slots.error} onRetry={slots.reload} /> : !slots.data.available ? (
                <p className="text-muted">Doctor is not available on this day. Please choose another date.</p>
              ) : (
                <div className="d-flex flex-wrap gap-2 mb-1">
                  {slots.data.slots.map((s) => (
                    <button type="button" key={s.time} disabled={s.booked || s.past} onClick={() => setSlot(s.time)}
                      className={`btn btn-sm slot-btn ${slot === s.time ? 'btn-primary' : 'btn-outline-primary'}`}>
                      {formatTime(s.time)}{s.booked && ' (booked)'}
                    </button>
                  ))}
                </div>
              )}
              {errors.slot && <div className="text-danger small mb-2">{errors.slot}</div>}
              <FormField className="mt-3" label="Reason for visit" id="reason" as="textarea" rows="3" maxLength="300" value={reason} error={errors.reason}
                onChange={(e) => setReason(e.target.value)} placeholder="Briefly describe your problem" />
              <button className="btn btn-primary" disabled={saving}>{saving ? 'Booking...' : user ? 'Confirm Booking' : 'Login to Book'}</button>
            </form>
          )}
        </div></div></div>
      </div>
    </div>
  );
}
