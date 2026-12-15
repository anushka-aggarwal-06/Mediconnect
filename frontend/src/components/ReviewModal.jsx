import { useState } from 'react';
import * as appointmentService from '../services/appointmentService';
import { getErrorMessage } from '../services/api';
import Modal from './ui/Modal';

export default function ReviewModal({ appointment, onDone, onClose }) {
  const [stars, setStars] = useState(5);
  const [comment, setComment] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const submit = async () => {
    setBusy(true);
    try { await appointmentService.review(appointment.id, { stars, comment }); onDone(); } catch (err) { setError(getErrorMessage(err)); } finally { setBusy(false); }
  };
  return (
    <Modal show title={`Rate ${appointment.doctor?.user?.name || 'your doctor'}`} onClose={onClose}
      footer={<><button className="btn btn-light" onClick={onClose}>Not now</button><button className="btn btn-primary" onClick={submit} disabled={busy}>Submit review</button></>}>
      <div className="fs-2 mb-2" role="radiogroup" aria-label="Rating">
        {[1, 2, 3, 4, 5].map((n) => (
          <button key={n} type="button" className="btn btn-link p-0 me-1 text-warning" aria-label={`${n} star${n > 1 ? 's' : ''}`} aria-checked={stars === n} role="radio" onClick={() => setStars(n)}>
            <i className={`bi ${n <= stars ? 'bi-star-fill' : 'bi-star'}`} /></button>))}
      </div>
      <textarea className="form-control" rows="3" maxLength="300" placeholder="Share your experience (optional)" aria-label="Review comment" value={comment} onChange={(e) => setComment(e.target.value)} />
      {error && <div className="alert alert-danger mt-3 mb-0 py-2">{error}</div>}
    </Modal>
  );
}
