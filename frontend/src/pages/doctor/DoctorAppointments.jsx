import { useState } from 'react';
import { Link } from 'react-router-dom';
import useFetch from '../../hooks/useFetch';
import usePagination from '../../hooks/usePagination';
import * as appointmentService from '../../services/appointmentService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import PageHeader from '../../components/ui/PageHeader';
import StatusTabs from '../../components/ui/StatusTabs';
import AppointmentTable from '../../components/AppointmentTable';
import Pagination from '../../components/ui/Pagination';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function DoctorAppointments() {
  const toast = useToast();
  const [status, setStatus] = useState('pending');
  const { page, setPage, limit, reset } = usePagination(8);
  const [pendingAction, setPendingAction] = useState(null);   // { appt, status }
  const [busy, setBusy] = useState(false);
  const { data, loading, error, reload } = useFetch(
    () => appointmentService.forDoctor({ status: status === 'all' ? undefined : status, page, limit }), [status, page]);

  const run = async () => {
    setBusy(true);
    try { await appointmentService.setStatus(pendingAction.appt.id, pendingAction.status); toast.success(`Appointment ${pendingAction.status}.`); setPendingAction(null); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const quick = async (a, s) => { try { await appointmentService.setStatus(a.id, s); toast.success(`Appointment ${s}.`); reload(); } catch (err) { toast.error(getErrorMessage(err)); } };

  return (
    <>
      <PageHeader title="Appointments" subtitle="Accept or reject requests and update the status of your consultations." />
      <StatusTabs value={status} onChange={(s) => { setStatus(s); reset(); }} />
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.appointments.length === 0 ? <div className="card"><EmptyState icon="bi-calendar-x" title="No appointments here">Nothing matches this filter.</EmptyState></div> : (
        <>
          <AppointmentTable appointments={data.appointments} role="doctor" renderActions={(a) => (
            <>
              {a.status === 'confirmed' && a.mode === 'video' && a.roomId && <Link className="btn btn-sm btn-success" to={`/app/consult/${a.id}`}><i className="bi bi-camera-video me-1" />Start</Link>}
              {a.status === 'pending' && <><button className="btn btn-sm btn-success" onClick={() => quick(a, 'confirmed')}>Accept</button>
                <button className="btn btn-sm btn-outline-danger" onClick={() => setPendingAction({ appt: a, status: 'rejected' })}>Reject</button></>}
              {a.status === 'confirmed' && <><button className="btn btn-sm btn-outline-success" onClick={() => setPendingAction({ appt: a, status: 'completed' })}>Mark complete</button>
                <button className="btn btn-sm btn-outline-danger" onClick={() => setPendingAction({ appt: a, status: 'cancelled' })}>Cancel</button></>}
              <Link className="btn btn-sm btn-outline-primary" to={`/app/doctor/appointments/${a.id}`}>Details</Link>
            </>
          )} />
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      <ConfirmModal show={!!pendingAction} danger={pendingAction?.status !== 'completed'} busy={busy} title={`Mark as ${pendingAction?.status}?`} confirmText="Yes, continue"
        message={pendingAction && `${pendingAction.appt.patient?.name} · ${pendingAction.appt.date} ${pendingAction.appt.slot}`} onConfirm={run} onCancel={() => setPendingAction(null)} />
    </>
  );
}
