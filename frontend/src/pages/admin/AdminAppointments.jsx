import { useState } from 'react';
import useFetch from '../../hooks/useFetch';
import usePagination from '../../hooks/usePagination';
import * as appointmentService from '../../services/appointmentService';
import PageHeader from '../../components/ui/PageHeader';
import StatusTabs from '../../components/ui/StatusTabs';
import AppointmentTable from '../../components/AppointmentTable';
import Pagination from '../../components/ui/Pagination';
import Spinner from '../../components/ui/Spinner';
import ErrorAlert from '../../components/ui/ErrorAlert';
import EmptyState from '../../components/ui/EmptyState';

export default function AdminAppointments() {
  const [status, setStatus] = useState('all');
  const [date, setDate] = useState('');
  const { page, setPage, limit, reset } = usePagination(10);
  const { data, loading, error, reload } = useFetch(
    () => appointmentService.all({ status: status === 'all' ? undefined : status, date: date || undefined, page, limit }), [status, date, page]);
  return (
    <>
      <PageHeader title="All appointments" subtitle="Read-only view of every booking on the platform." />
      <div className="d-flex flex-wrap gap-3 align-items-start mb-1">
        <StatusTabs value={status} onChange={(s) => { setStatus(s); reset(); }} />
        <div className="d-flex gap-2 mb-3"><input type="date" className="form-control form-control-sm" aria-label="Filter by date" value={date} onChange={(e) => { setDate(e.target.value); reset(); }} />
          {date && <button className="btn btn-sm btn-light" onClick={() => { setDate(''); reset(); }}>Clear</button>}</div>
      </div>
      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner /> : data?.appointments.length === 0 ? <div className="card"><EmptyState icon="bi-calendar-x" title="No appointments found" /></div> : (
        <><AppointmentTable appointments={data.appointments} role="admin" /><Pagination pagination={data.pagination} onPage={setPage} /></>
      )}
    </>
  );
}
