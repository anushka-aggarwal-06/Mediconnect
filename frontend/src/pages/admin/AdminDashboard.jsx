import useFetch from '../../hooks/useFetch';
import * as adminService from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import StatCard from '../../components/ui/StatCard';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import { STATUS_COLORS, rupees } from '../../utils/format';

// Ye data backend ke AGGREGATION pipelines se aata hai ($group, $lookup, $project).
export default function AdminDashboard() {
  const { data, loading, error, reload } = useFetch(async () => {
    const [summary, byDoctor, monthly, health] = await Promise.all([adminService.summary(), adminService.byDoctor(), adminService.monthly(), adminService.systemHealth()]);
    return { summary, byDoctor, monthly, health };
  }, []);
  if (loading) return <Spinner />;
  if (error) return <ErrorAlert message={error} onRetry={reload} />;
  const { summary: s, byDoctor, monthly, health } = data;
  const maxTotal = Math.max(1, ...byDoctor.map((r) => r.total));
  const maxMonth = Math.max(1, ...monthly.map((m) => m.total));

  return (
    <>
      <PageHeader title="Platform overview" subtitle="Live statistics calculated with MongoDB aggregation." />
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3"><StatCard icon="bi-people" label="Patients" value={s.users.patient} to="/app/admin/users" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-heart-pulse" label="Active doctors" value={s.activeDoctors} color="success" to="/app/admin/doctors" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-calendar-week" label="Appointments" value={s.appointments.total} color="info" to="/app/admin/appointments" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-cash-stack" label="Gross payments" value={rupees(s.revenue?.gross || 0)} color="warning" /></div>
      </div>
      <div className="row g-3 mb-4">
        <div className="col-6 col-lg-3"><StatCard icon="bi-percent" label="Platform fee earned" value={rupees(s.revenue?.platformFee || 0)} color="success" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-arrow-counterclockwise" label="Refunded" value={rupees(s.revenue?.refunded || 0)} color="info" /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-hdd-network" label={`API · cache: ${health.cache || 'n/a'}`} value={health.success ? 'Healthy' : 'Down'} color={health.success ? 'success' : 'danger'} /></div>
        <div className="col-6 col-lg-3"><StatCard icon="bi-speedometer" label={`Cache hit rate · ${health.memoryMb || 0} MB RAM`} value={`${Math.round((health.cacheHitRate || 0) * 100)}%`} color="primary" /></div>
      </div>
      <div className="row g-4">
        <div className="col-lg-4"><div className="card h-100"><div className="card-body">
          <h5 className="mb-3">Appointments by status</h5>
          {Object.entries(s.appointments.byStatus).map(([st, n]) => (
            <div className="mb-3" key={st}><div className="d-flex justify-content-between small"><span className="text-capitalize"><span className={`badge bg-${STATUS_COLORS[st]} me-2`}>&nbsp;</span>{st}</span><strong>{n}</strong></div>
              <div className="bar-track"><div className="bar-fill" style={{ width: `${(n / s.appointments.total) * 100}%` }} /></div></div>))}
        </div></div></div>
        <div className="col-lg-8"><div className="card h-100"><div className="card-body">
          <h5 className="mb-3">Appointments per month</h5>
          <div className="d-flex align-items-end gap-3" style={{ height: 170 }}>
            {monthly.map((m) => (
              <div key={m.month} className="flex-fill text-center">
                <div className="small fw-semibold">{m.total}</div>
                <div style={{ height: `${(m.total / maxMonth) * 120}px`, background: 'var(--brand)', borderRadius: '6px 6px 0 0', minHeight: 4 }} title={`${m.completed} completed`} />
                <div className="small text-muted mt-1">{m.month.slice(5)}/{m.month.slice(2, 4)}</div>
              </div>))}
          </div>
        </div></div></div>
        <div className="col-12"><div className="card"><div className="card-body">
          <h5 className="mb-3">Appointments by doctor</h5>
          <div className="table-responsive"><table className="table mb-0">
            <thead><tr><th>Doctor</th><th>Specialization</th><th style={{ width: '30%' }}>Total</th><th>Completed</th><th>Pending</th><th className="text-end">Est. revenue</th></tr></thead>
            <tbody>{byDoctor.map((r) => (
              <tr key={r.doctorId}><td className="fw-medium">{r.name}</td><td>{r.specialization}</td>
                <td><div className="d-flex align-items-center gap-2"><div className="bar-track flex-fill"><div className="bar-fill" style={{ width: `${(r.total / maxTotal) * 100}%` }} /></div><strong>{r.total}</strong></div></td>
                <td>{r.completed}</td><td>{r.pending}</td><td className="text-end">{rupees(r.revenue)}</td></tr>))}</tbody>
          </table></div>
        </div></div></div>
      </div>
    </>
  );
}
