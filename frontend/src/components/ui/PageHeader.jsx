export default function PageHeader({ title, subtitle, children }) {
  return (
    <div className="d-flex flex-wrap justify-content-between align-items-start gap-2 mb-4">
      <div><h2 className="h3 mb-1">{title}</h2>{subtitle && <p className="text-muted mb-0">{subtitle}</p>}</div>
      <div className="d-flex gap-2 flex-wrap">{children}</div>
    </div>
  );
}
