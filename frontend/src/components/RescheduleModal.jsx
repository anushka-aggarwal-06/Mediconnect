import { useEffect, useState } from 'react';
import useFetch from '../hooks/useFetch';
import * as doctorService from '../services/doctorService';
import * as appointmentService from '../services/appointmentService';
import { getErrorMessage } from '../services/api';
import { formatDate, formatTime, todayStr } from '../utils/format';
import Modal from './ui/Modal';
import Spinner from './ui/Spinner';

export default function RescheduleModal({ appointment, onDone, onClose }) {
  const [date, setDate] = useState(todayStr());
  const [slot, setSlot] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const slots = useFetch(() => doctorService.slots(appointment.doctor.id, date), [date]);
  useEffect(() => { setSlot(''); }, [date]);

  const submit = async () => {
    setBusy(true); setError('');
    try { onDone(await appointmentService.reschedule(appointment.id, { date, slot })); }
    catch (err) { setError(getErrorMessage(err)); slots.reload(); } finally { setBusy(false); }
  };
  return (
    <Modal show title="Reschedule appointment" onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose}>Close</button><button className="btn btn-primary" disabled={!slot || busy} onClick={submit}>{busy ? 'Moving...' : 'Confirm new time'}</button></>}>
      <p className="text-muted small">Current: {formatDate(appointment.date)} at {formatTime(appointment.slot)}. You can reschedule up to 2 times, until 2 hours before the visit.</p>
      <label className="form-label fw-medium" htmlFor="rs-date">New date</label>
      <input id="rs-date" type="date" className="form-control mb-3" min={todayStr()} value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
      {slots.loading ? <Spinner small text="Loading slots..." /> : !slots.data?.available ? <p className="text-muted">No slots on this day.</p> : (
        <div className="d-flex flex-wrap gap-2">{slots.data.slots.map((s) => (
          <button key={s.time} type="button" disabled={s.booked || s.past} onClick={() => setSlot(s.time)} className={`btn btn-sm slot-btn ${slot === s.time ? 'btn-primary' : 'btn-outline-primary'}`}>{formatTime(s.time)}</button>))}</div>
      )}
      {error && <div className="alert alert-danger mt-3 mb-0 py-2">{error}</div>}
    </Modal>
  );
}
