import useFetch from '../hooks/useFetch';
import * as doctorService from '../services/doctorService';
import StatCard from './ui/StatCard';
import Spinner from './ui/Spinner';
import { rupees } from '../utils/format';

// Doctor earnings (backend aggregation of completed + paid appointments, minus the platform fee).
export default function EarningsPanel() {
  const { data, loading, error } = useFetch(() => doctorService.earnings(), []);
  if (loading) return <Spinner small text="" />;
  if (error) return null;
  const max = Math.max(1, ...data.monthly.map((m) => m.doctorNet));
  return (
    <div className="mb-4">
      <h5 className="mb-2">Earnings</h5>
      <div className="row g-3 mb-3">
        <div className="col-6 col-lg-3"><StatCard icon="bi-cash-stack" label="Net earnings" value={rupees(data.totals.net)} color="success" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-calendar-month" label="This month (net)" value={rupees(data.totals.thisMonthNet)} color="primary" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-hourglass-split" label={`Upcoming paid (${data.totals.upcomingCount})`} value={rupees(data.totals.upcomingPaid)} color="warning" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-clipboard2-pulse" label="Consultations done" value={data.totals.consultations} color="info" /></div>
      </div>
      <div className="card"><div className="card-body">
        <div className="small text-muted mb-2">Net per month after the {data.platformFeePercent}% platform fee</div>
        {data.monthly.length === 0 ? <div className="text-muted small">Completed paid consultations will appear here.</div> : (
          <div className="d-flex align-items-end gap-3" style={{ height: 120 }}>{data.monthly.map((m) => (
            <div key={m.month} className="text-center flex-fill"><div className="small fw-medium">{rupees(m.doctorNet)}</div>
              <div style={{ height: `${Math.max((m.doctorNet / max) * 70, 4)}px`, background: 'var(--brand)', borderRadius: 6 }} title={`${m.consultations} consultations`} /><div className="small text-muted">{m.month}</div></div>))}</div>)}
      </div></div>
    </div>
  );
}
