import { useEffect, useRef, useState } from 'react';
import * as paymentService from '../services/paymentService';
import * as appointmentService from '../services/appointmentService';
import { getErrorMessage } from '../services/api';
import { formatCountdown, formatDate, formatTime, rupees } from '../utils/format';
import Modal from './ui/Modal';

// CHECKOUT: the slot is HELD for a few minutes (countdown). Steps: create order -> pay (mock or Razorpay) -> server verifies the signature -> confirmed.
export default function CheckoutModal({ appointment, onPaid, onClose, onExpired }) {
  const [left, setLeft] = useState(() => Math.max((new Date(appointment.holdExpiresAt) - Date.now()) / 1000, 0));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [config, setConfig] = useState(null);
  const done = useRef(false);

  useEffect(() => { paymentService.config().then(setConfig).catch((e) => setError(getErrorMessage(e))); }, []);
  useEffect(() => {                                   // countdown timer with cleanup
    const t = setInterval(() => setLeft((new Date(appointment.holdExpiresAt) - Date.now()) / 1000), 1000);
    return () => clearInterval(t);
  }, [appointment.holdExpiresAt]);
  useEffect(() => { if (left <= 0 && !done.current) { done.current = true; onExpired?.(); } }, [left, onExpired]);

  const finish = async (payload) => {
    const confirmed = await appointmentService.confirm(appointment.id, payload);
    done.current = true; onPaid(confirmed);
  };

  const pay = async () => {
    setBusy(true); setError('');
    try {
      if (appointment.fee <= 0) return await finish({});
      const order = await paymentService.createOrder(appointment.id);
      if (order.provider === 'razorpay') {
        const Razorpay = await paymentService.loadRazorpay();
        await new Promise((resolve, reject) => new Razorpay({
          key: order.keyId, amount: order.amount * 100, currency: order.currency, order_id: order.id, name: 'MediConnect', description: 'Consultation fee',
          handler: (r) => finish({ orderId: r.razorpay_order_id, paymentId: r.razorpay_payment_id, signature: r.razorpay_signature }).then(resolve, reject),
          modal: { ondismiss: () => reject(new Error('Payment window closed')) },
        }).open());
      } else {
        const gw = await paymentService.mockPay(order.id);   // the fake gateway signs the payment
        await finish({ orderId: gw.orderId, paymentId: gw.paymentId, signature: gw.signature });
      }
    } catch (err) { setError(err.response ? getErrorMessage(err) : err.message); } finally { setBusy(false); }
  };

  const cancelHold = async () => { try { await appointmentService.cancel(appointment.id, 'Payment abandoned'); } catch { /* hold also expires by itself */ } onClose(); };
  const d = appointment.doctor;
  return (
    <Modal show title="Complete your booking" onClose={cancelHold}
      footer={<><button className="btn btn-light" onClick={cancelHold} disabled={busy}>Release slot</button>
        <button className="btn btn-primary" onClick={pay} disabled={busy || left <= 0 || !config}>{busy ? 'Processing...' : appointment.fee > 0 ? `Pay ${rupees(appointment.fee)}` : 'Confirm free booking'}</button></>}>
      <div className={`alert ${left < 60 ? 'alert-danger' : 'alert-warning'} d-flex justify-content-between align-items-center py-2`}>
        <span><i className="bi bi-stopwatch me-2" />Slot reserved for you</span><strong data-testid="hold-timer">{formatCountdown(left)}</strong>
      </div>
      <ul className="list-unstyled mb-3">
        <li><strong>{d?.user?.name}</strong> · {d?.specialization}</li>
        <li><i className="bi bi-calendar-event me-2 text-primary" />{formatDate(appointment.date)} at {formatTime(appointment.slot)}</li>
        <li><i className={`bi ${appointment.mode === 'video' ? 'bi-camera-video' : 'bi-hospital'} me-2 text-primary`} />{appointment.mode === 'video' ? 'Video consultation' : 'In-person visit'}</li>
      </ul>
      <div className="d-flex justify-content-between border-top pt-2"><span>Consultation fee</span><strong>{rupees(appointment.fee)}</strong></div>
      <p className="small text-muted mt-2 mb-0">{config?.provider === 'mock' ? 'Demo mode: a simulated payment gateway is used (no real money). ' : ''}Free cancellation up to 24 hours before the visit; 50% refund up to 2 hours before.</p>
      {error && <div className="alert alert-danger mt-3 mb-0 py-2">{error}</div>}
    </Modal>
  );
}
