import { STATUS_COLORS } from '../../utils/format';
export default function StatusBadge({ status }) {
  const c = STATUS_COLORS[status] || 'light';
  return <span className={`badge rounded-pill bg-${c}${c === 'warning' ? ' text-dark' : ''} text-capitalize`}>{status}</span>;
}
