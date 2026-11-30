import { useRef, useState } from 'react';
import useFetch from '../../hooks/useFetch';
import usePagination from '../../hooks/usePagination';
import * as documentService from '../../services/documentService';
import * as appointmentService from '../../services/appointmentService';
import { getErrorMessage } from '../../services/api';
import { useToast } from '../../context/ToastContext';
import { validateDocument } from '../../utils/validators';
import { formatDate, formatTime } from '../../utils/format';
import PageHeader from '../../components/ui/PageHeader';
import FormField from '../../components/ui/FormField';
import Pagination from '../../components/ui/Pagination';
import ConfirmModal from '../../components/ui/ConfirmModal';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function PatientDocuments() {
  const toast = useToast();
  const { page, setPage, limit } = usePagination(6);
  const fileRef = useRef(null);                     // useRef: file input ko reset karne ke liye
  const [form, setForm] = useState({ title: '', appointment: '' });
  const [file, setFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [progress, setProgress] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [toDelete, setToDelete] = useState(null);

  const docs = useFetch(() => documentService.mine({ page, limit }), [page]);
  const appts = useFetch(() => appointmentService.mine({ limit: 50 }), []);

  const submit = async (e) => {
    e.preventDefault();
    const found = validateDocument({ title: form.title, file });
    setErrors(found);
    if (Object.keys(found).length) return;
    setUploading(true); setProgress(0);
    try {
      await documentService.upload({ file, title: form.title, appointment: form.appointment }, setProgress); // progress callback
      toast.success('Document uploaded.');
      setForm({ title: '', appointment: '' }); setFile(null); if (fileRef.current) fileRef.current.value = '';
      page === 1 ? docs.reload() : setPage(1);
    } catch (err) { toast.error(getErrorMessage(err)); } finally { setUploading(false); setProgress(0); }
  };

  const handleDownload = async (doc) => { try { await documentService.download(doc); } catch (err) { toast.error(getErrorMessage(err)); } };
  const confirmDelete = async () => {
    try { await documentService.remove(toDelete.id); toast.success('Document deleted.'); setToDelete(null); docs.reload(); }
    catch (err) { toast.error(getErrorMessage(err)); }
  };

  return (
    <>
      <PageHeader title="Medical Documents" subtitle="Upload reports (PDF, JPG, PNG, WEBP up to 5 MB). Attach one to an appointment to share it with that doctor." />
      <div className="card mb-4"><div className="card-body">
        <form onSubmit={submit} noValidate><div className="row g-3 align-items-start">
          <div className="col-md-4"><FormField label="Title" id="doc-title" value={form.title} error={errors.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="e.g. Blood test report" className="mb-0" /></div>
          <div className="col-md-4"><FormField label="Attach to appointment (optional)" id="doc-appt" as="select" value={form.appointment} onChange={(e) => setForm({ ...form, appointment: e.target.value })} className="mb-0">
            <option value="">Not attached (private)</option>
            {(appts.data?.appointments || []).filter((a) => !['cancelled', 'rejected'].includes(a.status)).map((a) => <option key={a.id} value={a.id}>{a.doctor?.user?.name} · {formatDate(a.date)} {formatTime(a.slot)}</option>)}
          </FormField></div>
          <div className="col-md-4"><FormField label="File" id="doc-file" type="file" accept=".pdf,image/png,image/jpeg,image/webp" ref={fileRef} error={errors.file} className="mb-0"
            onChange={(e) => setFile(e.target.files[0] || null)} /></div>
        </div>
          {uploading && <div className="progress mt-3" role="progressbar" aria-valuenow={progress} aria-valuemin="0" aria-valuemax="100" style={{ height: 22 }}>
            <div className="progress-bar progress-bar-striped progress-bar-animated" style={{ width: `${progress}%`, background: 'var(--brand)' }}>{progress}%</div></div>}
          <button className="btn btn-primary mt-3" disabled={uploading}><i className="bi bi-cloud-arrow-up me-2" />{uploading ? 'Uploading...' : 'Upload document'}</button>
        </form>
      </div></div>

      <ErrorAlert message={docs.error} onRetry={docs.reload} />
      {docs.loading ? <Spinner /> : docs.data?.documents.length === 0 ? <div className="card"><EmptyState icon="bi-folder2-open" title="No documents yet">Your uploaded reports will appear here.</EmptyState></div> : (
        <>
          <div className="card"><div className="table-responsive"><table className="table table-hover mb-0">
            <thead><tr><th>Title</th><th>File</th><th>Attached to</th><th>Uploaded</th><th className="text-end">Actions</th></tr></thead>
            <tbody>{docs.data.documents.map((d) => (
              <tr key={d.id}>
                <td className="fw-medium">{d.title}</td>
                <td className="small"><i className={`bi ${d.mimeType === 'application/pdf' ? 'bi-file-earmark-pdf text-danger' : 'bi-file-earmark-image text-primary'} me-1`} />{d.originalName} <span className="text-muted">({d.sizeLabel})</span></td>
                <td className="small">{d.appointment ? `${formatDate(d.appointment.date)} ${formatTime(d.appointment.slot)}` : <span className="text-muted">Private</span>}</td>
                <td className="small">{new Date(d.createdAt).toLocaleDateString('en-IN')}</td>
                <td className="text-end"><div className="d-inline-flex gap-1">
                  <button className="btn btn-sm btn-outline-primary" onClick={() => handleDownload(d)}><i className="bi bi-download" /></button>
                  <button className="btn btn-sm btn-outline-danger" onClick={() => setToDelete(d)} aria-label={`Delete ${d.title}`}><i className="bi bi-trash" /></button></div></td>
              </tr>))}</tbody>
          </table></div></div>
          <Pagination pagination={docs.data.pagination} onPage={setPage} />
        </>
      )}
      <ConfirmModal show={!!toDelete} danger title="Delete document?" confirmText="Delete" message={toDelete && `"${toDelete.title}" will be permanently deleted.`} onConfirm={confirmDelete} onCancel={() => setToDelete(null)} />
    </>
  );
}
