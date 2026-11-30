import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import usePagination from '../../hooks/usePagination';
import * as adminService from '../../services/adminService';
import { getErrorMessage } from '../../services/api';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Avatar from '../../components/ui/Avatar';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

const ROLE_COLORS = { patient: 'info', doctor: 'success', admin: 'dark' };

export default function AdminUsers() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [role, setRole] = useState('');
  const [search, setSearch] = useState('');
  const q = useDebounce(search, 400);
  const { page, setPage, limit, reset } = usePagination(10);
  const [toDelete, setToDelete] = useState(null);
  const { data, loading, error, reload } = useFetch(() => adminService.users({ role: role || undefined, q: q || undefined, page, limit }), [role, q, page]);

  const update = async (u, body, okMsg) => {
    try { await adminService.updateUser(u.id, body); toast.success(okMsg); reload(); } catch (err) { toast.error(getErrorMessage(err)); }
  };
  const confirmDelete = async () => {
    try { await adminService.deleteUser(toDelete.id); toast.success('User deleted.'); setToDelete(null); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); setToDelete(null); }
  };

  return (
    <>
      <PageHeader title="Users & roles" subtitle="Manage patient and admin accounts. Doctor accounts are managed from the Doctors page." />
      <div className="row g-2 mb-3">
        <div className="col-md-5"><div className="input-group"><span className="input-group-text bg-white"><i className="bi bi-search" /></span>
          <input className="form-control" placeholder="Search name or email" aria-label="Search users" value={search} onChange={(e) => { setSearch(e.target.value); reset(); }} /></div></div>
        <div className="col-md-3"><select className="form-select" aria-label="Filter by role" value={role} onChange={(e) => { setRole(e.target.value); reset(); }}>
          <option value="">All roles</option><option value="patient">Patients</option><option value="doctor">Doctors</option><option value="admin">Admins</option></select></div>
      </div>
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.users.length === 0 ? <div className="card"><EmptyState icon="bi-people" title="No users found" /></div> : (
        <>
          <div className="card"><div className="table-responsive"><table className="table table-hover mb-0">
            <thead><tr><th>User</th><th>Phone</th><th>Role</th><th>Status</th><th>Joined</th><th className="text-end">Actions</th></tr></thead>
            <tbody>{data.users.map((u) => {
              const self = u.id === me.id; const isDoctor = u.role === 'doctor';
              return (
                <tr key={u.id}>
                  <td><div className="d-flex align-items-center gap-2"><Avatar name={u.name} src={u.avatar} size={34} /><div><div className="fw-medium">{u.name}{self && <span className="badge bg-light text-dark ms-2">You</span>}</div><div className="small text-muted">{u.email}</div></div></div></td>
                  <td className="small">{u.phone || '-'}</td>
                  <td><span className={`badge rounded-pill bg-${ROLE_COLORS[u.role]} text-capitalize`}>{u.role}</span></td>
                  <td><span className={`badge rounded-pill ${u.isActive ? 'bg-success' : 'bg-secondary'}`}>{u.isActive ? 'Active' : 'Deactivated'}</span></td>
                  <td className="small">{new Date(u.createdAt).toLocaleDateString('en-IN')}</td>
                  <td className="text-end"><div className="d-inline-flex gap-1 flex-wrap justify-content-end">
                    {!self && <button className="btn btn-sm btn-outline-secondary" onClick={() => update(u, { isActive: !u.isActive }, u.isActive ? 'User deactivated.' : 'User activated.')}>{u.isActive ? 'Deactivate' : 'Activate'}</button>}
                    {!self && !isDoctor && <button className="btn btn-sm btn-outline-primary" onClick={() => update(u, { role: u.role === 'admin' ? 'patient' : 'admin' }, 'Role updated.')}>{u.role === 'admin' ? 'Make patient' : 'Make admin'}</button>}
                    {!self && !isDoctor && <button className="btn btn-sm btn-outline-danger" onClick={() => setToDelete(u)} aria-label={`Delete ${u.name}`}><i className="bi bi-trash" /></button>}
                  </div></td>
                </tr>);
            })}</tbody>
          </table></div></div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      <ConfirmModal show={!!toDelete} danger title="Delete user?" confirmText="Delete" onConfirm={confirmDelete} onCancel={() => setToDelete(null)}
        message={toDelete && `${toDelete.name} and their uploaded documents will be removed. Users with appointment history cannot be deleted; deactivate them instead.`} />
    </>
  );
}
