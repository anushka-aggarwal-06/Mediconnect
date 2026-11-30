import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import * as appointmentService from '../../services/appointmentService';
import * as documentService from '../../services/documentService';
import { useAuth } from '../../context/AuthContext';
import PageHeader from '../../components/ui/PageHeader';
import StatCard from '../../components/ui/StatCard';
import AppointmentTable from '../../components/AppointmentTable';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientDashboard() {
  const { user } = useAuth();
  // 4 requests ek saath (Promise.all). limit=1 kyunki hume sirf pagination.total chahiye.
  const { data, loading, error, reload } = useFetch(async () => {
    const [pending, confirmed, completed, docs, recent] = await Promise.all([
      appointmentService.mine({ status: 'pending', limit: 1 }), appointmentService.mine({ status: 'confirmed', limit: 1 }),
      appointmentService.mine({ status: 'completed', limit: 1 }), documentService.mine({ limit: 1 }), appointmentService.mine({ limit: 5 }),
    ]);
    return { pending: pending.pagination.total, confirmed: confirmed.pagination.total, completed: completed.pagination.total, docs: docs.pagination.total, recent: recent.appointments };
  }, []);

  return (
    <>
      <PageHeader title={`Hello, ${user.name.split(' ')[0]} 👋`} subtitle="Here is what is happening with your health appointments.">
        <Link to="/doctors" className="btn btn-primary"><i className="bi bi-search-heart me-2" />Find a doctor</Link>
      </PageHeader>
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data && (
        <>
          <div className="row g-3 mb-4">
            <div className="col-6 col-lg-3"><StatCard icon="bi-hourglass-split" label="Pending" value={data.pending} color="warning" to="/app/patient/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-calendar-check" label="Confirmed" value={data.confirmed} color="primary" to="/app/patient/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-check2-circle" label="Completed" value={data.completed} color="success" to="/app/patient/appointments" /></div>
            <div className="col-6 col-lg-3"><StatCard icon="bi-folder2-open" label="Documents" value={data.docs} color="info" to="/app/patient/documents" /></div>
          </div>
          <div className="d-flex justify-content-between align-items-center mb-2"><h5 className="mb-0">Recent appointments</h5><Link to="/app/patient/appointments">View all</Link></div>
          {data.recent.length === 0 ? <div className="card"><EmptyState icon="bi-calendar-plus" title="No appointments yet"><Link to="/doctors" className="btn btn-primary mt-2">Book your first appointment</Link></EmptyState></div>
            : <AppointmentTable appointments={data.recent} role="patient" />}
        </>
      )}
    </>
  );
}
