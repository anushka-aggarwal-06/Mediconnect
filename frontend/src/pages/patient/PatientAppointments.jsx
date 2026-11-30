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
import Modal from '../../components/ui/Modal';
import PrescriptionView from '../../components/PrescriptionView';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientAppointments() {
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const { page, setPage, limit, reset } = usePagination(8);
  const [toCancel, setToCancel] = useState(null);
  const [viewRx, setViewRx] = useState(null);
  const [busy, setBusy] = useState(false);

  const { data, loading, error, reload } = useFetch(
    () => appointmentService.mine({ status: status === 'all' ? undefined : status, page, limit }), [status, page]);

  const confirmCancel = async () => {
    setBusy(true);
    try { await appointmentService.cancel(toCancel.id); toast.success('Appointment cancelled.'); setToCancel(null); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); } finally { setBusy(false); }
  };

  return (
    <>
      <PageHeader title="My Appointments" subtitle="Track, view prescriptions and cancel your bookings."><Link to="/doctors" className="btn btn-primary"><i className="bi bi-plus-lg me-1" />New booking</Link></PageHeader>
      <StatusTabs value={status} onChange={(s) => { setStatus(s); reset(); }} />
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.appointments.length === 0 ? <div className="card"><EmptyState icon="bi-calendar-x" title="No appointments found">Nothing here for this filter.</EmptyState></div> : (
        <>
          <AppointmentTable appointments={data.appointments} role="patient" renderActions={(a) => (
            <>
              {a.prescription && <button className="btn btn-sm btn-outline-primary" onClick={() => setViewRx(a)}><i className="bi bi-prescription2 me-1" />Prescription</button>}
              {['pending', 'confirmed'].includes(a.status) && <button className="btn btn-sm btn-outline-danger" onClick={() => setToCancel(a)}>Cancel</button>}
            </>
          )} />
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      <ConfirmModal show={!!toCancel} danger title="Cancel appointment?" confirmText="Yes, cancel" busy={busy}
        message={toCancel && `Cancel your appointment with ${toCancel.doctor?.user?.name} on ${toCancel.date} at ${toCancel.slot}? The slot will be freed.`}
        onConfirm={confirmCancel} onCancel={() => setToCancel(null)} />
      <Modal show={!!viewRx} title={`Prescription · ${viewRx?.doctor?.user?.name || ''}`} onClose={() => setViewRx(null)}><PrescriptionView prescription={viewRx?.prescription} /></Modal>
    </>
  );
}
