import { useEffect, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import * as doctorService from '../../services/doctorService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { DAY_NAMES, formatTime } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';

// 08:00 se 17:30 tak, har 30 minute
const TIMES = Array.from({ length: 20 }, (_, i) => `${String(8 + Math.floor(i / 2)).padStart(2, '0')}:${i % 2 ? '30' : '00'}`);
const ORDER = [1, 2, 3, 4, 5, 6, 0];   // Monday se shuru

export default function DoctorAvailability() {
  const toast = useToast();
  const profile = useFetch(() => doctorService.myProfile(), []);
  const [map, setMap] = useState({});     // { dayNumber: [slots] }
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (profile.data) setMap(Object.fromEntries(profile.data.availability.map((a) => [a.day, a.slots])));
  }, [profile.data]);

  const toggle = (day, time) => setMap((m) => {
    const cur = m[day] || [];
    return { ...m, [day]: cur.includes(time) ? cur.filter((t) => t !== time) : [...cur, time].sort() };
  });
  const setAll = (day, on) => setMap((m) => ({ ...m, [day]: on ? TIMES.filter((t) => t >= '09:00' && t <= '15:00') : [] }));
  const copyMonday = () => setMap((m) => Object.fromEntries(ORDER.map((d) => [d, d === 0 ? [] : [...(m[1] || [])]])));

  const save = async () => {
    setSaving(true);
    try {
      const availability = Object.entries(map).filter(([, slots]) => slots.length).map(([day, slots]) => ({ day: Number(day), slots }));
      await doctorService.updateMyAvailability(availability);
      toast.success('Availability saved. Patients will see the new slots.'); profile.reload();
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setSaving(false); }
  };

  if (profile.loading) return <Spinner />;
  return (
    <>
      <PageHeader title="Manage availability" subtitle="Choose the time slots patients can book on each weekday.">
        <button className="btn btn-outline-secondary" onClick={copyMonday}>Copy Monday to Mon-Sat</button>
        <button className="btn btn-primary" onClick={save} disabled={saving}>{saving ? 'Saving...' : 'Save availability'}</button>
      </PageHeader>
      <ErrorAlert message={profile.error} onRetry={profile.reload} />
      <div className="row g-3">
        {ORDER.map((day) => (
          <div className="col-lg-6" key={day}><div className="availability-day">
            <div className="d-flex justify-content-between align-items-center mb-2">
              <strong>{DAY_NAMES[day]}</strong>
              <div className="small"><button className="btn btn-link btn-sm p-0 me-2" onClick={() => setAll(day, true)}>9-3 default</button><button className="btn btn-link btn-sm p-0 text-danger" onClick={() => setAll(day, false)}>Clear</button></div>
            </div>
            <div className="d-flex flex-wrap gap-2">{TIMES.map((t) => (
              <button key={t} type="button" className={`chip ${(map[day] || []).includes(t) ? 'on' : ''}`} aria-pressed={(map[day] || []).includes(t)} onClick={() => toggle(day, t)}>{formatTime(t)}</button>))}</div>
          </div></div>
        ))}
      </div>
    </>
  );
}
