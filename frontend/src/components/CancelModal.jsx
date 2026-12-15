import { useState } from 'react';
import useFetch from '../hooks/useFetch';
import * as appointmentService from '../services/appointmentService';
import { getErrorMessage } from '../services/api';
import { rupees } from '../utils/format';
import Modal from './ui/Modal';
import Spinner from './ui/Spinner';

// Shows the REFUND the patient will get (policy calculated on the server) before cancelling.
export default function CancelModal({ appointment, onDone, onClose }) {
  const preview = useFetch(() => appointmentService.cancelPreview(appointment.id), [appointment.id]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const go = async () => {
    setBusy(true);
    try { onDone(await appointmentService.cancel(appointment.id)); } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };
  const q = preview.data?.quote;
  return (
    <Modal show title="Cancel appointment?" onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose} disabled={busy}>Keep appointment</button><button className="btn btn-danger" onClick={go} disabled={busy || preview.loading}>{busy ? 'Cancelling...' : 'Yes, cancel'}</button></>}>
      <p className="text-muted">With {appointment.doctor?.user?.name} on {appointment.date} at {appointment.slot}. The slot will be freed for other patients.</p>
      {preview.loading ? <Spinner small text="" /> : q && (
        <div className={`alert ${preview.data.paid ? 'alert-info' : 'alert-secondary'} mb-0`}>
          {preview.data.paid ? <><strong>Refund: {rupees(q.refundAmount)}</strong> of {rupees(preview.data.amount)} ({q.percent}%)<div className="small">{q.rule}</div></> : q.rule}
        </div>
      )}
      {error && <div className="alert alert-danger mt-3 mb-0 py-2">{error}</div>}
    </Modal>
  );
}
