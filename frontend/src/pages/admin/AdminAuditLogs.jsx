import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import usePagination from '../../hooks/usePagination';
import * as adminService from '../../services/adminService';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

const ROLES = ['', 'patient', 'doctor', 'admin', 'anonymous'];
const TYPES = ['', 'record', 'document', 'appointment', 'prescription', 'user', 'audit'];

// AUDIT LOG viewer: who accessed which sensitive record, from which IP, when (admin only, itself audited).
export default function AdminAuditLogs() {
  const [f, setF] = useState({ action: '', actorRole: '', entityType: '', from: '', to: '' });
  const { page, setPage, reset } = usePagination(20);
  const summary = useFetch(() => adminService.auditSummary(), []);
  const { data, loading, error, reload } = useFetch(() => adminService.auditLogs({ ...Object.fromEntries(Object.entries(f).filter(([, v]) => v)), page, limit: 20 }), [f.action, f.actorRole, f.entityType, f.from, f.to, page]);
  const set = (k) => (e) => { setF({ ...f, [k]: e.target.value }); reset(); };
  const failed = (a) => /denied|failed/.test(a);

  return (
    <>
      <PageHeader title="Audit logs" subtitle={`Append-only trail of access to medical data. Entries are deleted automatically after ${data?.retentionDays ?? 365} days (retention policy).`} />
      <div className="d-flex flex-wrap gap-2 mb-3">{(summary.data || []).slice(0, 8).map((r) => <button key={r.action} className="btn btn-sm btn-outline-secondary" onClick={() => { setF({ ...f, action: r.action }); reset(); }}>{r.action} <span className="badge bg-secondary">{r.count}</span></button>)}</div>
      <div className="filter-bar mb-3"><div className="row g-2">
        <div className="col-md-3"><input className="form-control" placeholder="Action starts with... (e.g. document)" aria-label="Action" value={f.action} onChange={set('action')} /></div>
        <div className="col-6 col-md-2"><select className="form-select" aria-label="Actor role" value={f.actorRole} onChange={set('actorRole')}>{ROLES.map((r) => <option key={r} value={r}>{r || 'Any role'}</option>)}</select></div>
        <div className="col-6 col-md-2"><select className="form-select" aria-label="Entity type" value={f.entityType} onChange={set('entityType')}>{TYPES.map((r) => <option key={r} value={r}>{r || 'Any entity'}</option>)}</select></div>
        <div className="col-6 col-md-2"><input type="date" className="form-control" aria-label="From" value={f.from} onChange={set('from')} /></div>
        <div className="col-6 col-md-2"><input type="date" className="form-control" aria-label="To" value={f.to} onChange={set('to')} /></div>
        <div className="col-md-1"><button className="btn btn-light w-100" aria-label="Clear filters" onClick={() => { setF({ action: '', actorRole: '', entityType: '', from: '', to: '' }); reset(); }}>×</button></div>
      </div></div>
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.logs.length === 0 ? <div className="card"><EmptyState icon="bi-shield-check" title="No audit entries">Nothing matches these filters.</EmptyState></div> : (
        <><div className="card"><div className="table-responsive"><table className="table table-hover mb-0">
          <thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th>IP</th></tr></thead>
          <tbody>{data.logs.map((l) => (
            <tr key={l.id}><td className="small text-nowrap">{new Date(l.at).toLocaleString('en-IN')}</td>
              <td>{l.actor?.name || <span className="text-muted">anonymous</span>}<div className="small text-muted text-capitalize">{l.actorRole}</div></td>
              <td><span className={`badge ${failed(l.action) ? 'bg-danger' : 'bg-light text-dark border'}`}>{l.action}</span></td>
              <td className="small">{l.entityType}<div className="text-muted text-truncate" style={{ maxWidth: 160 }}>{l.entityId}</div></td><td className="small">{l.ip}</td></tr>))}</tbody>
        </table></div></div><Pagination pagination={data.pagination} onPage={setPage} /></>)}
    </>
  );
}
