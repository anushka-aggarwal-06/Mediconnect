// Generic modal (Bootstrap classes). children = modal body.
export default function Modal({ show, title, onClose, children, footer, size = '' }) {
  if (!show) return null;
  return (
    <div className="modal d-block modal-backdrop-custom" role="dialog" aria-modal="true" onClick={onClose}>
      <div className={`modal-dialog modal-dialog-centered modal-dialog-scrollable ${size}`} onClick={(e) => e.stopPropagation()}>
        <div className="modal-content border-0 shadow">
          <div className="modal-header border-0 pb-0"><h5 className="modal-title">{title}</h5><button className="btn-close" aria-label="Close" onClick={onClose} /></div>
          <div className="modal-body">{children}</div>
          {footer && <div className="modal-footer border-0 pt-0">{footer}</div>}
        </div>
      </div>
    </div>
  );
}
