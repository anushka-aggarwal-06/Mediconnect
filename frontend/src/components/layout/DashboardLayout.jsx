import { useState } from 'react';
import { Link, Outlet, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Sidebar from './Sidebar';
import Avatar from '../ui/Avatar';
import NotificationBell from '../NotificationBell';

// Sidebar + top bar + page (Outlet). Mobile par sidebar toggle hota hai.
export default function DashboardLayout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  return (
    <div className="dash-shell">
      <Sidebar role={user.role} open={open} onNavigate={() => setOpen(false)} />
      {open && <div className="sidebar-overlay" onClick={() => setOpen(false)} />}
      <div className="dash-main">
        <header className="dash-top">
          <button className="btn btn-light d-lg-none" onClick={() => setOpen(!open)} aria-label="Toggle menu"><i className="bi bi-list fs-5" /></button>
          <Link to="/" className="text-decoration-none text-muted small d-none d-md-inline"><i className="bi bi-house me-1" />Public site</Link>
          <div className="ms-auto d-flex align-items-center gap-3">
            <div className="text-end d-none d-sm-block lh-sm"><div className="fw-medium">{user.name}</div><div className="small text-muted text-capitalize">{user.role}</div></div>
            <NotificationBell />
            <Avatar name={user.name} src={user.avatar} size={38} />
            <button className="btn btn-outline-secondary btn-sm" onClick={() => { logout(); navigate('/'); }}><i className="bi bi-box-arrow-right me-1" />Logout</button>
          </div>
        </header>
        <div className="dash-content"><Outlet /></div>
      </div>
    </div>
  );
}
