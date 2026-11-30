const TABS = ['all', 'pending', 'confirmed', 'completed', 'cancelled', 'rejected'];
export default function StatusTabs({ value, onChange }) {
  return (
    <ul className="nav nav-pills status-tabs mb-3 flex-wrap">
      {TABS.map((t) => (
        <li className="nav-item" key={t}><button className={`nav-link text-capitalize ${value === t ? 'active' : ''}`} onClick={() => onChange(t)}>{t}</button></li>
      ))}
    </ul>
  );
}
