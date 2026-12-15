import { useEffect, useMemo, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import * as doctorService from '../../services/doctorService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DAY_NAMES, formatTime } from '../../utils/format';
import { TIMEZONES, generateSlots } from '../../utils/slots';
import PageHeader from '../../components/ui/PageHeader';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';

const ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday first

// AVAILABILITY BUILDER: weekly rules + slot length + buffer + leave days + time zone.
// The server turns these rules into bookable slots (same algorithm as the live preview here).
export default function DoctorAvailability() {
  const toast = useToast();
  const profile = useFetch(() => doctorService.myProfile(), []);
  const [rules, setRules] = useState([]);        // [{ day, startTime, endTime }]
  const [slotMins, setSlotMins] = useState(30);
  const [bufferMins, setBufferMins] = useState(0);
  const [timezone, setTimezone] = useState('Asia/Kolkata');
  const [leaves, setLeaves] = useState([]);       // [{ date, reason }]
  const [leave, setLeave] = useState({ date: '', reason: '' });
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const d = profile.data; if (!d) return;
    setSlotMins(d.slotMins || 30); setBufferMins(d.bufferMins || 0); setTimezone(d.timezone || 'Asia/Kolkata'); setLeaves(d.leaves || []);
    setRules(d.rules?.length ? d.rules : d.availability.flatMap((a) => (a.slots.length ? [{ day: a.day, startTime: a.slots[0], endTime: a.slots[a.slots.length - 1] }] : [])));
  }, [profile.data]);

  const preview = useMemo(() => Object.fromEntries(ORDER.map((day) => [day, [...new Set(rules.filter((r) => r.day === day).flatMap((r) => generateSlots(r.startTime, r.endTime, slotMins, bufferMins)))].sort()])), [rules, slotMins, bufferMins]);
  const total = Object.values(preview).reduce((n, s) => n + s.length, 0);
  const invalid = rules.some((r) => !r.startTime || !r.endTime || r.endTime <= r.startTime);

  const update = (i, patch) => setRules((rs) => rs.map((r, idx) => (idx === i ? { ...r, ...patch } : r)));
  const addRule = (day) => setRules((rs) => [...rs, { day, startTime: '09:00', endTime: '13:00' }]);
  const copyMonday = () => { const mon = rules.filter((r) => r.day === 1); setRules([...mon, ...[2, 3, 4, 5].flatMap((day) => mon.map((r) => ({ ...r, day })))]); };
  const addLeave = () => { if (!leave.date || leaves.some((l) => l.date === leave.date)) return; setLeaves([...leaves, leave].sort((a, b) => a.date.localeCompare(b.date))); setLeave({ date: '', reason: '' }); };

  const save = async () => {
    if (invalid) return toast.error('Every time range needs an end time after its start time.');
    setSaving(true);
    try {
      const r = await doctorService.updateMySchedule({ rules, slotMins: Number(slotMins), bufferMins: Number(bufferMins), leaves, timezone });
      toast.success(`Schedule saved: ${r.generatedSlots} weekly slots generated.`); profile.reload();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };

  if (profile.loading) return <Spinner />;
  return (
    <>
      <PageHeader title="Availability builder" subtitle="Set your weekly hours; MediConnect generates the bookable slots for you.">
        <button className="btn btn-outline-secondary" onClick={copyMonday}>Copy Monday to Tue-Fri</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save schedule'}</button>
      </PageHeader>
      <ErrorAlert message={profile.error} onRetry={profile.reload} />
      <div className="card mb-4"><div className="card-body"><div className="row g-3">
        <div className="col-md-3"><label className="form-label fw-medium" htmlFor="sm">Slot length</label>
          <select id="sm" className="form-select" value={slotMins} onChange={(e) => setSlotMins(Number(e.target.value))}>{[10, 15, 20, 30, 45, 60].map((m) => <option key={m} value={m}>{m} minutes</option>)}</select></div>
        <div className="col-md-3"><label className="form-label fw-medium" htmlFor="bm">Buffer between slots</label>
          <select id="bm" className="form-select" value={bufferMins} onChange={(e) => setBufferMins(Number(e.target.value))}>{[0, 5, 10, 15].map((m) => <option key={m} value={m}>{m ? `${m} minutes` : 'No buffer'}</option>)}</select></div>
        <div className="col-md-4"><label className="form-label fw-medium" htmlFor="tz">Time zone</label>
          <select id="tz" className="form-select" value={timezone} onChange={(e) => setTimezone(e.target.value)}>{[...new Set([timezone, ...TIMEZONES])].map((z) => <option key={z}>{z}</option>)}</select></div>
        <div className="col-md-2 d-flex align-items-end"><div><div className="text-muted small">Slots per week</div><div className="fs-4 fw-bold" data-testid="slot-total">{total}</div></div></div>
      </div></div></div>
      <div className="row g-3 mb-4">
        {ORDER.map((day) => (
          <div className="col-lg-6" key={day}><div className="availability-day">
            <div className="d-flex justify-content-between align-items-center mb-2"><strong>{DAY_NAMES[day]}</strong><button className="btn btn-link btn-sm p-0" onClick={() => addRule(day)}>+ Add hours</button></div>
            {rules.map((r, i) => r.day === day && (
              <div className="d-flex gap-2 align-items-center mb-2" key={i}>
                <input type="time" className="form-control form-control-sm" aria-label={`${DAY_NAMES[day]} start`} value={r.startTime} onChange={(e) => update(i, { startTime: e.target.value })} />
                <span>to</span>
                <input type="time" className={`form-control form-control-sm ${r.endTime <= r.startTime ? 'is-invalid' : ''}`} aria-label={`${DAY_NAMES[day]} end`} value={r.endTime} onChange={(e) => update(i, { endTime: e.target.value })} />
                <button className="btn btn-sm btn-outline-danger" aria-label="Remove hours" onClick={() => setRules((rs) => rs.filter((_, idx) => idx !== i))}>×</button>
              </div>))}
            {preview[day].length === 0 ? <div className="small text-muted">Day off</div> : <div className="d-flex flex-wrap gap-1">{preview[day].map((t) => <span className="chip on" key={t}>{formatTime(t)}</span>)}</div>}
          </div></div>))}
      </div>
      <div className="card"><div className="card-body">
        <h6 className="mb-3"><i className="bi bi-calendar-x me-2" />Leave days (no slots are offered)</h6>
        <div className="row g-2 mb-3">
          <div className="col-md-3"><input type="date" className="form-control" aria-label="Leave date" min={new Date().toLocaleDateString('en-CA')} value={leave.date} onChange={(e) => setLeave({ ...leave, date: e.target.value })} /></div>
          <div className="col-md-5"><input className="form-control" aria-label="Leave reason" placeholder="Reason (optional)" value={leave.reason} onChange={(e) => setLeave({ ...leave, reason: e.target.value })} /></div>
          <div className="col-md-2"><button className="btn btn-outline-primary" onClick={addLeave}>Add leave</button></div>
        </div>
        {leaves.length === 0 ? <p className="text-muted small mb-0">No leave days planned.</p> : <div className="d-flex flex-wrap gap-2">{leaves.map((l) => (
          <span className="badge text-bg-light border fs-6 fw-normal" key={l.date}>{l.date}{l.reason && ` · ${l.reason}`} <button className="btn-close ms-2" style={{ fontSize: '.6rem' }} aria-label={`Remove leave ${l.date}`} onClick={() => setLeaves(leaves.filter((x) => x.date !== l.date))} /></span>))}</div>}
        <p className="small text-muted mt-3 mb-0">Existing bookings on a leave day are kept; contact those patients or cancel them from Appointments (they are refunded in full).</p>
      </div></div>
    </>
  );
}
