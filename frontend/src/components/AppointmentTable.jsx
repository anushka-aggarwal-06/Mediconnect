import StatusBadge from './ui/StatusBadge';
import Avatar from './ui/Avatar';
import { formatDate, formatTime } from '../utils/format';

// Ek hi table teeno roles ke liye: role = patient | doctor | admin. Actions parent se render prop se aate hain.
export default function AppointmentTable({ appointments, role, renderActions }) {
  const showPatient = role !== 'patient';
  const showDoctor = role !== 'doctor';
  return (
    <div className="card"><div className="table-responsive">
      <table className="table table-hover mb-0">
        <thead><tr>
          {showPatient && <th>Patient</th>}{showDoctor && <th>Doctor</th>}<th>Date & time</th><th>Reason</th><th>Status</th>{renderActions && <th className="text-end">Actions</th>}
        </tr></thead>
        <tbody>
          {appointments.map((a) => (
            <tr key={a.id}>
              {showPatient && <td><div className="d-flex align-items-center gap-2"><Avatar name={a.patient?.name} src={a.patient?.avatar} size={32} /><div><div className="fw-medium">{a.patient?.name}</div><div className="small text-muted">{a.patient?.phone || a.patient?.email}</div></div></div></td>}
              {showDoctor && <td><div className="fw-medium">{a.doctor?.user?.name}</div><div className="small text-muted">{a.doctor?.specialization}</div></td>}
              <td><div>{formatDate(a.date)}</div><div className="small text-muted">{formatTime(a.slot)}</div></td>
              <td className="small" style={{ maxWidth: 240 }}>{a.reason}</td>
              <td><StatusBadge status={a.status} /></td>
              {renderActions && <td className="text-end"><div className="d-inline-flex gap-1 flex-wrap justify-content-end">{renderActions(a)}</div></td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div></div>
  );
}
