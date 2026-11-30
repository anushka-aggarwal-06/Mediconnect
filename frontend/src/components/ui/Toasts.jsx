import { useToast } from '../../context/ToastContext';
const ICONS = { success: 'bi-check-circle-fill', danger: 'bi-exclamation-triangle-fill', info: 'bi-info-circle-fill' };

export default function Toasts() {
  const { toasts, remove } = useToast();
  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className={`mc-toast mc-toast-${t.type}`} role="alert">
          <i className={`bi ${ICONS[t.type]} me-2`} />
          <span className="flex-grow-1">{t.message}</span>
          <button className="btn-close btn-close-white ms-2" aria-label="Close" onClick={() => remove(t.id)} />
        </div>
      ))}
    </div>
  );
}
