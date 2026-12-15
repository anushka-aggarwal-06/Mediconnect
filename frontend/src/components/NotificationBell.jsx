import { useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as notificationService from '../services/notificationService';
import { timeAgo } from '../utils/format';

// In-app notifications: polls every 30 s (cleanup on unmount). Dropdown is plain React state, no Bootstrap JS needed.
export default function NotificationBell() {
  const [data, setData] = useState({ notifications: [], unread: 0 });
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const navigate = useNavigate();

  const load = () => notificationService.list({ limit: 8 }).then(setData).catch(() => {});
  useEffect(() => { load(); const t = setInterval(load, 30000); return () => clearInterval(t); }, []);
  useEffect(() => {
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener('mousedown', away); return () => document.removeEventListener('mousedown', away);
  }, []);

  const openOne = async (n) => { setOpen(false); if (!n.read) await notificationService.markRead(n.id).catch(() => {}); load(); if (n.link) navigate(n.link); };
  const all = async () => { await notificationService.readAll().catch(() => {}); load(); };

  return (
    <div className="position-relative" ref={box}>
      <button className="btn btn-light position-relative" aria-label="Notifications" onClick={() => setOpen(!open)}>
        <i className="bi bi-bell fs-5" />
        {data.unread > 0 && <span className="position-absolute top-0 start-100 translate-middle badge rounded-pill bg-danger" data-testid="unread-count">{data.unread > 9 ? '9+' : data.unread}</span>}
      </button>
      {open && (
        <div className="notif-panel card shadow">
          <div className="d-flex justify-content-between align-items-center px-3 py-2 border-bottom"><strong>Notifications</strong>{data.unread > 0 && <button className="btn btn-link btn-sm p-0" onClick={all}>Mark all read</button>}</div>
          {data.notifications.length === 0 ? <div className="p-3 text-muted small">You are all caught up.</div> : data.notifications.map((n) => (
            <button key={n.id} className={`notif-item ${n.read ? '' : 'unread'}`} onClick={() => openOne(n)}>
              <div className="fw-medium small">{n.title}</div><div className="small text-muted">{n.message}</div><div className="small text-muted opacity-75">{timeAgo(n.createdAt)}</div>
            </button>))}
        </div>
      )}
    </div>
  );
}
