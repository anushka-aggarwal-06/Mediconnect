// Confirm dialog (Bootstrap styling). show=false ho to kuch render nahi hota (conditional rendering).
export default function ConfirmModal({ show, title = 'Are you sure?', message, confirmText = 'Confirm', danger = false, busy = false, onConfirm, onCancel }) {
  if (!show) return null;
  return (
    <div className="modal d-block modal-backdrop-custom" role="dialog" aria-modal="true" onClick={onCancel}>
      <div className="modal-dialog modal-dialog-centered" onClick={(e) => e.stopPropagation()}>
        <div className="modal-content border-0 shadow">
          <div className="modal-header border-0 pb-0"><h5 className="modal-title">{title}</h5><button className="btn-close" aria-label="Close" onClick={onCancel} /></div>
          <div className="modal-body text-muted">{message}</div>
          <div className="modal-footer border-0 pt-0">
            <button className="btn btn-light" onClick={onCancel} disabled={busy}>Cancel</button>
            <button className={`btn ${danger ? 'btn-danger' : 'btn-primary'}`} onClick={onConfirm} disabled={busy}>{busy ? 'Please wait...' : confirmText}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
