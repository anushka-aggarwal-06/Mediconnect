import { Link } from 'react-router-dom';
import Avatar from './ui/Avatar';
import { rupees } from '../utils/format';

// REUSABLE COMPONENT: "doctor" PROP se data aata hai. Home aur Doctors page dono use karte hain.
export default function DoctorCard({ doctor }) {
  return (
    <div className="card h-100 doctor-card">
      <div className="card-body d-flex flex-column">
        <div className="d-flex align-items-center gap-3 mb-3">
          <Avatar name={doctor.user?.name} src={doctor.user?.avatar} size={58} />
          <div className="min-w-0">
            <h5 className="mb-1 text-truncate">{doctor.user?.name}</h5>
            <span className="badge bg-info-subtle text-info-emphasis">{doctor.specialization}</span>
          </div>
        </div>
        <p className="text-muted small flex-grow-1 mb-3">{doctor.bio || 'Experienced specialist.'}</p>
        <ul className="list-unstyled small mb-3">
          <li><i className="bi bi-hospital me-2 text-primary" />{doctor.hospital}</li>
          <li><i className="bi bi-mortarboard me-2 text-primary" />{doctor.experience} years experience</li>
          <li><i className="bi bi-star-fill me-2 text-warning" />{doctor.rating} rating</li>
        </ul>
        <div className="d-flex justify-content-between align-items-center">
          <strong className="fs-5">{rupees(doctor.fee)}</strong>
          <Link to={`/doctors/${doctor.id}`} className="btn btn-primary btn-sm">Book Appointment</Link>
        </div>
      </div>
    </div>
  );
}
