import { Link } from 'react-router-dom';
// Props: icon (bootstrap-icons), label, value, color, to (optional link)
export default function StatCard({ icon, label, value, color = 'primary', to }) {
  const body = (
    <div className="card stat-card h-100"><div className="card-body d-flex align-items-center gap-3">
      <div className={`stat-icon bg-${color}-subtle text-${color}-emphasis`}><i className={`bi ${icon}`} /></div>
      <div><div className="text-muted small">{label}</div><div className="fs-3 fw-bold lh-1">{value}</div></div>
    </div></div>
  );
  return to ? <Link to={to} className="text-decoration-none text-body">{body}</Link> : body;
}
