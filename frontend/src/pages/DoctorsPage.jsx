import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import useDebounce from '../hooks/useDebounce';
import * as doctorService from '../services/doctorService';
import DoctorCard from '../components/DoctorCard';
import Pagination from '../components/ui/Pagination';
import Spinner from '../components/ui/Spinner';
import ErrorAlert from '../components/ui/ErrorAlert';
import EmptyState from '../components/ui/EmptyState';

// Search + filter + sort + pagination. Filters URL me save hote hain (?q=heart&page=2) isliye refresh/back par bhi bache rehte hain.
export default function DoctorsPage() {
  const [params, setParams] = useSearchParams();
  const q = params.get('q') || '';
  const specialization = params.get('specialization') || '';
  const sort = params.get('sort') || 'rating';
  const maxFee = params.get('maxFee') || '';
  const page = Number(params.get('page')) || 1;

  const setParam = (key, value) => setParams((prev) => {
    const next = new URLSearchParams(prev);
    if (value) next.set(key, value); else next.delete(key);
    if (key !== 'page') next.delete('page'); // filter badla to page 1
    return next;
  }, { replace: true });

  const [search, setSearch] = useState(q);
  const debounced = useDebounce(search, 400);
  useEffect(() => { if (debounced !== q) setParam('q', debounced); /* eslint-disable-next-line */ }, [debounced]);

  const specs = useFetch(() => doctorService.specializations(), []);
  const { data, loading, error, reload } = useFetch(
    () => doctorService.list({ q: q || undefined, specialization: specialization || undefined, sort, maxFee: maxFee || undefined, page, limit: 6 }),
    [q, specialization, sort, maxFee, page],
  );

  return (
    <div className="container my-4">
      <h2 className="mb-3">Find a Doctor</h2>
      <div className="filter-bar mb-4"><div className="row g-2">
        <div className="col-lg-4"><div className="input-group"><span className="input-group-text bg-white"><i className="bi bi-search" /></span>
          <input className="form-control" placeholder="Search name, specialization or hospital" aria-label="Search doctors" value={search} onChange={(e) => setSearch(e.target.value)} /></div></div>
        <div className="col-6 col-lg-3"><select className="form-select" aria-label="Specialization" value={specialization} onChange={(e) => setParam('specialization', e.target.value)}>
          <option value="">All specializations</option>{(specs.data || []).map((s) => <option key={s} value={s}>{s}</option>)}</select></div>
        <div className="col-6 col-lg-2"><select className="form-select" aria-label="Maximum fee" value={maxFee} onChange={(e) => setParam('maxFee', e.target.value)}>
          <option value="">Any fee</option><option value="500">Up to ₹500</option><option value="800">Up to ₹800</option><option value="1000">Up to ₹1000</option></select></div>
        <div className="col-12 col-lg-3"><select className="form-select" aria-label="Sort" value={sort} onChange={(e) => setParam('sort', e.target.value)}>
          <option value="rating">Sort: Top rated</option><option value="fee_asc">Sort: Fee low to high</option><option value="fee_desc">Sort: Fee high to low</option><option value="experience">Sort: Most experienced</option></select></div>
      </div></div>

      <ErrorAlert message={error} onRetry={reload} />
      {loading ? <Spinner text="Searching doctors..." /> : data?.doctors.length === 0 ? (
        <EmptyState icon="bi-search" title="No doctors found">Try a different name or clear the filters.</EmptyState>
      ) : (
        <>
          <div className="row g-4">{data?.doctors.map((d) => <div className="col-md-6 col-lg-4" key={d.id}><DoctorCard doctor={d} /></div>)}</div>
          <Pagination pagination={data?.pagination} onPage={(p) => setParam('page', String(p))} />
        </>
      )}
    </div>
  );
}
