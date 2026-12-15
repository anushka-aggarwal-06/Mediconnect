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
import Modal from '../../components/ui/Modal';
import PrescriptionView from '../../components/PrescriptionView';
import CheckoutModal from '../../components/CheckoutModal';
import RescheduleModal from '../../components/RescheduleModal';
import CancelModal from '../../components/CancelModal';
import ReviewModal from '../../components/ReviewModal';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientAppointments() {
  const toast = useToast();
  const [status, setStatus] = useState('all');
  const { page, setPage, limit, reset } = usePagination(8);
  const [dialog, setDialog] = useState(null);       // { type: 'cancel' | 'reschedule' | 'pay' | 'rx' | 'review', appt }
  const close = () => setDialog(null);

  const { data, loading, error, reload } = useFetch(
    () => appointmentService.mine({ status: status === 'all' ? undefined : status, page, limit }), [status, page]);

  const done = (msg) => (result) => { toast.success(typeof msg === 'function' ? msg(result) : msg); close(); reload(); };
  const pdf = async (a) => { try { await appointmentService.downloadPrescription(a); } catch (err) { toast.error(getErrorMessage(err)); } };

  return (
    <>
      <PageHeader title="My Appointments" subtitle="Join video calls, reschedule, cancel with refund, rate doctors and download prescriptions."><Link to="/doctors" className="btn btn-primary"><i className="bi bi-plus-lg me-1" />New booking</Link></PageHeader>
      <StatusTabs value={status} onChange={(s) => { setStatus(s); reset(); }} />
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.appointments.length === 0 ? <div className="card"><EmptyState icon="bi-calendar-x" title="No appointments found">Nothing here for this filter.</EmptyState></div> : (
        <>
          <AppointmentTable appointments={data.appointments} role="patient" renderActions={(a) => (
            <>
              {a.status === 'confirmed' && a.mode === 'video' && a.roomId && <Link className="btn btn-sm btn-success" to={`/app/consult/${a.id}`}><i className="bi bi-camera-video me-1" />Join</Link>}
              {a.status === 'held' && <button className="btn btn-sm btn-warning" onClick={() => setDialog({ type: 'pay', appt: a })}>Pay now</button>}
              {a.prescription && <><button className="btn btn-sm btn-outline-primary" onClick={() => setDialog({ type: 'rx', appt: a })}><i className="bi bi-prescription2 me-1" />Rx</button>
                <button className="btn btn-sm btn-outline-primary" onClick={() => pdf(a)} aria-label="Download prescription PDF"><i className="bi bi-file-earmark-pdf" /></button></>}
              {a.status === 'completed' && !a.rated && <button className="btn btn-sm btn-outline-warning" onClick={() => setDialog({ type: 'review', appt: a })}><i className="bi bi-star me-1" />Rate</button>}
              {['pending', 'confirmed'].includes(a.status) && <button className="btn btn-sm btn-outline-secondary" onClick={() => setDialog({ type: 'reschedule', appt: a })}>Reschedule</button>}
              {['held', 'pending', 'confirmed'].includes(a.status) && <button className="btn btn-sm btn-outline-danger" onClick={() => setDialog({ type: 'cancel', appt: a })}>Cancel</button>}
            </>
          )} />
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      {dialog?.type === 'cancel' && <CancelModal appointment={dialog.appt} onClose={close} onDone={done((r) => (r.refund?.refundAmount > 0 ? `Appointment cancelled. ₹${r.refund.refundAmount} will be refunded.` : 'Appointment cancelled.'))} />}
      {dialog?.type === 'reschedule' && <RescheduleModal appointment={dialog.appt} onClose={close} onDone={done('Appointment rescheduled.')} />}
      {dialog?.type === 'pay' && <CheckoutModal appointment={dialog.appt} onClose={() => { close(); reload(); }} onExpired={() => { toast.error('Slot hold expired.'); close(); reload(); }} onPaid={done('Payment verified. Appointment confirmed!')} />}
      {dialog?.type === 'review' && <ReviewModal appointment={dialog.appt} onClose={close} onDone={done('Thanks for your review!')} />}
      <Modal show={dialog?.type === 'rx'} title={`Prescription · ${dialog?.appt?.doctor?.user?.name || ''}`} onClose={close}
        footer={dialog?.appt && <button className="btn btn-primary" onClick={() => pdf(dialog.appt)}><i className="bi bi-download me-1" />Signed PDF</button>}>
        <PrescriptionView prescription={dialog?.appt?.prescription} /></Modal>
    </>
  );
}
