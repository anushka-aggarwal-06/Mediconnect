import { NavLink } from 'react-router-dom';

// Role ke hisaab se sidebar links (role-based UI)
const MENUS = {
  patient: [['/app/patient', 'bi-speedometer2', 'Dashboard', true], ['/doctors', 'bi-search-heart', 'Find Doctors'], ['/app/patient/appointments', 'bi-calendar-check', 'My Appointments'], ['/app/patient/records', 'bi-shield-lock', 'Health Records'], ['/app/patient/documents', 'bi-folder2-open', 'Medical Documents'], ['/app/patient/profile', 'bi-person-gear', 'Profile']],
  doctor: [['/app/doctor', 'bi-speedometer2', 'Dashboard', true], ['/app/doctor/appointments', 'bi-calendar-check', 'Appointments'], ['/app/doctor/availability', 'bi-clock-history', 'Availability Builder'], ['/app/doctor/profile', 'bi-person-gear', 'Profile']],
  admin: [['/app/admin', 'bi-graph-up', 'Overview', true], ['/app/admin/doctors', 'bi-heart-pulse', 'Doctors'], ['/app/admin/users', 'bi-people', 'Users & Roles'], ['/app/admin/appointments', 'bi-calendar-week', 'All Appointments'], ['/app/admin/audit', 'bi-shield-check', 'Audit Logs'], ['/app/admin/profile', 'bi-person-gear', 'Profile']],
};

export default function Sidebar({ role, open, onNavigate }) {
  return (
    <aside className={`sidebar ${open ? 'open' : ''}`}>
      <div className="sidebar-brand"><i className="bi bi-heart-pulse-fill me-2" />MediConnect</div>
      <div className="sidebar-role text-capitalize">{role} panel</div>
      <nav className="nav flex-column">
        {MENUS[role].map(([to, icon, label, end]) => (
          <NavLink key={to} to={to} end={!!end} className="sidebar-link" onClick={onNavigate}><i className={`bi ${icon} me-3`} />{label}</NavLink>
        ))}
      </nav>
    </aside>
  );
}
