export default function EmptyState({ icon = 'bi-inbox', title, children }) {
  return (
    <div className="text-center py-5 text-muted">
      <i className={`bi ${icon} display-5`} />
      <h5 className="mt-3">{title}</h5>
      <div>{children}</div>
    </div>
  );
}
