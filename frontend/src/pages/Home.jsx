import { Link } from 'react-router-dom';
import useFetch from '../hooks/useFetch';
import * as doctorService from '../services/doctorService';
import DoctorCard from '../components/DoctorCard';
import Spinner from '../components/ui/Spinner';
import ErrorAlert from '../components/ui/ErrorAlert';

const FEATURES = [
  ['bi-search-heart', 'Find the right doctor', 'Search by name or specialization, filter by fee and sort by rating.'],
  ['bi-calendar2-check', 'Book in seconds', 'Pick a free slot. The system never double-books a time.'],
  ['bi-folder2-open', 'Keep records together', 'Upload reports and share them with your doctor for a visit.'],
];

export default function Home() {
  const { data, loading, error, reload } = useFetch(() => doctorService.list({ limit: 3 }), []);
  return (
    <>
      <section className="hero">
        <div className="container py-5">
          <div className="row align-items-center py-4 g-4">
            <div className="col-lg-7">
              <h1 className="display-5 fw-bold">Healthcare that fits your schedule.</h1>
              <p className="lead opacity-75">Find trusted specialists, book appointments online and manage your medical documents in one secure place.</p>
              <Link to="/doctors" className="btn btn-light btn-lg me-2">Find a Doctor</Link>
              <Link to="/register" className="btn btn-outline-light btn-lg">Create Account</Link>
            </div>
            <div className="col-lg-5"><div className="row g-3">
              {[['8+', 'Specialist doctors'], ['24/7', 'Online booking'], ['3', 'Role-based panels'], ['JWT', 'Secure login']].map(([n, l]) => (
                <div className="col-6" key={l}><div className="hero-stat"><div className="fs-3 fw-bold">{n}</div><div className="small opacity-75">{l}</div></div></div>
              ))}
            </div></div>
          </div>
        </div>
      </section>
      <section className="container my-5"><div className="row g-4 text-center">
        {FEATURES.map(([icon, title, text]) => (
          <div className="col-md-4" key={title}><span className="feature-icon"><i className={`bi ${icon}`} /></span><h5 className="mt-3">{title}</h5><p className="text-muted">{text}</p></div>
        ))}
      </div></section>
      <section className="container mb-5">
        <div className="d-flex justify-content-between align-items-center mb-3"><h3 className="mb-0">Featured Doctors</h3><Link to="/doctors">View all <i className="bi bi-arrow-right" /></Link></div>
        {loading && <Spinner text="Loading doctors..." />}
        <ErrorAlert message={error} onRetry={reload} />
        <div className="row g-4">{data?.doctors.map((d) => <div className="col-md-4" key={d.id}><DoctorCard doctor={d} /></div>)}</div>
      </section>
    </>
  );
}
