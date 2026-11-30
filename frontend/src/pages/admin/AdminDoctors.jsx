import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import useDebounce from '../../hooks/useDebounce';
import usePagination from '../../hooks/usePagination';
import * as doctorService from '../../services/doctorService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { rupees } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import Pagination from '../../components/ui/Pagination';
import ConfirmModal from '../../components/ui/ConfirmModal';
import DoctorFormModal from '../../components/DoctorFormModal';
import Avatar from '../../components/ui/Avatar';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

// Full-stack CRUD: Create (modal), Read (table), Update (modal / toggle), Delete (confirm)
export default function AdminDoctors() {
  const toast = useToast();
  const [search, setSearch] = useState('');
  const q = useDebounce(search, 400);
  const { page, setPage, limit, reset } = usePagination(8);
  const [editing, setEditing] = useState(undefined);   // undefined = modal band, null = naya, object = edit
  const [toDelete, setToDelete] = useState(null);
  const { data, loading, error, reload } = useFetch(() => doctorService.listAll({ q: q || undefined, page, limit, sort: 'experience' }), [q, page]);

  const toggleActive = async (d) => {
    try { await doctorService.update(d.id, { isActive: !d.isActive }); toast.success(d.isActive ? 'Doctor deactivated.' : 'Doctor activated.'); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };
  const confirmDelete = async () => {
    try { await doctorService.remove(toDelete.id); toast.success('Doctor deleted.'); setToDelete(null); reload(); }
    catch (err) { toast.error(getErrorMessage(err)); setToDelete(null); }
  };

  return (
    <>
      <PageHeader title="Doctors" subtitle="Add, update, deactivate or delete doctor records.">
        <button className="btn btn-primary" onClick={() => setEditing(null)}><i className="bi bi-plus-lg me-1" />Add doctor</button>
      </PageHeader>
      <div className="mb-3" style={{ maxWidth: 380 }}><div className="input-group"><span className="input-group-text bg-white"><i className="bi bi-search" /></span>
        <input className="form-control" placeholder="Search doctors" aria-label="Search doctors" value={search} onChange={(e) => { setSearch(e.target.value); reset(); }} /></div></div>
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.doctors.length === 0 ? <div className="card"><EmptyState icon="bi-heart-pulse" title="No doctors found" /></div> : (
        <>
          <div className="card"><div className="table-responsive"><table className="table table-hover mb-0">
            <thead><tr><th>Doctor</th><th>Specialization</th><th>Hospital</th><th>Experience</th><th>Fee</th><th>Status</th><th className="text-end">Actions</th></tr></thead>
            <tbody>{data.doctors.map((d) => (
              <tr key={d.id}>
                <td><div className="d-flex align-items-center gap-2"><Avatar name={d.user.name} src={d.user.avatar} size={36} /><div><div className="fw-medium">{d.user.name}</div><div className="small text-muted">{d.user.email}</div></div></div></td>
                <td>{d.specialization}</td><td className="small">{d.hospital}</td><td>{d.experience} yrs</td><td>{rupees(d.fee)}</td>
                <td><span className={`badge rounded-pill ${d.isActive ? 'bg-success' : 'bg-secondary'}`}>{d.isActive ? 'Active' : 'Inactive'}</span></td>
                <td className="text-end"><div className="d-inline-flex gap-1">
                  <button className="btn btn-sm btn-outline-primary" onClick={() => setEditing(d)} aria-label={`Edit ${d.user.name}`}><i className="bi bi-pencil" /></button>
                  <button className="btn btn-sm btn-outline-secondary" onClick={() => toggleActive(d)}>{d.isActive ? 'Deactivate' : 'Activate'}</button>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => setToDelete(d)} aria-label={`Delete ${d.user.name}`}><i className="bi bi-trash" /></button></div></td>
              </tr>))}</tbody>
          </table></div></div>
          <Pagination pagination={data.pagination} onPage={setPage} />
        </>
      )}
      <DoctorFormModal show={editing !== undefined} doctor={editing || null} onClose={() => setEditing(undefined)} onSaved={() => { setEditing(undefined); reload(); }} />
      <ConfirmModal show={!!toDelete} danger title="Delete doctor?" confirmText="Delete" onConfirm={confirmDelete} onCancel={() => setToDelete(null)}
        message={toDelete && `${toDelete.user.name} will be removed permanently. Doctors with appointment history cannot be deleted; deactivate them instead.`} />
    </>
  );
}
