import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import * as appointmentService from '../../services/appointmentService';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PageHeader from '../../components/ui/PageHeader';
import StatCard from '../../components/ui/StatCard';
import AppointmentTable from '../../components/AppointmentTable';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';
import EarningsPanel from '../../components/EarningsPanel';
import { todayStr } from '../../utils/format';

export default function DoctorDashboard() {
  const { user, doctorProfile } = useAuth();
  const toast = useToast();
  const { data, loading, error, reload } = useFetch(async () => {
    const [pending, confirmed, completed, today, requests] = await Promise.all([
      appointmentService.forDoctor({ status: 'pending', limit: 1 }), appointmentService.forDoctor({ status: 'confirmed', limit: 1 }),
      appointmentService.forDoctor({ status: 'completed', limit: 1 }), appointmentService.forDoctor({ date: todayStr(), limit: 50 }),
      appointmentService.forDoctor({ status: 'pending', limit: 5 }),
    ]);
    return { pending: pending.pagination.total, confirmed: confirmed.pagination.total, completed: completed.pagination.total,
      today: today.appointments.filter((a) => ['pending', 'confirmed'].includes(a.status)).length, requests: requests.appointments };
  }, []);

  const act = async (a, status) => {
    try { await appointmentService.setStatus(a.id, status); toast.success(`Appointment ${status}.`); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <>
      <PageHeader title={`Welcome, ${user.name}`} subtitle={doctorProfile ? `${doctorProfile.specialization} · ${doctorProfile.hospital}` : ''} />
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-3"><StatCard icon="bi-calendar-day" label="Today" value={data.today} color="primary" to="/app/doctor/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-hourglass-split" label="Pending requests" value={data.pending} color="warning" to="/app/doctor/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-calendar-check" label="Confirmed" value={data.confirmed} color="info" to="/app/doctor/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-check2-circle" label="Completed" value={data.completed} color="success" to="/app/doctor/appointments" /></div>
          </div>
          <EarningsPanel />
          <div className="d-flex justify-content-between align-items-center mb-2"><h5 className="mb-0">New appointment requests</h5><Link to="/app/doctor/appointments">View all</Link></div>
          {data.requests.length === 0 ? <div className="card"><EmptyState icon="bi-inbox" title="No pending requests">New patient bookings will appear here.</EmptyState></div> : (
            <AppointmentTable appointments={data.requests} role="doctor" renderActions={(a) => (
              <>
                <button className="btn btn-sm btn-success" onClick={() => act(a, 'confirmed')}>Accept</button>
                <button className="btn btn-sm btn-outline-danger" onClick={() => act(a, 'rejected')}>Reject</button>
                <Link className="btn btn-sm btn-outline-primary" to={`/app/doctor/appointments/${a.id}`}>Details</Link>
              </>
            )} />
          )}
        </>
      )}
    </>
  );
}
