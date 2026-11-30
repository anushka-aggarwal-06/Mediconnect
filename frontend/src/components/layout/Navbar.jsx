import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';
import Avatar from '../ui/Avatar';

export default function Navbar() {
  const { user, logout } = useAuth(); // Context se user mila, koi prop nahi
  const navigate = useNavigate();
  return (
    <nav className="navbar navbar-expand-lg navbar-dark bg-brand sticky-top">
      <div className="container">
        <Link className="navbar-brand fw-bold" to="/"><i className="bi bi-heart-pulse-fill me-2" />MediConnect</Link>
        <button className="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-label="Toggle navigation"><span className="navbar-toggler-icon" /></button>
        <div className="collapse navbar-collapse" id="mainNav">
          <ul className="navbar-nav me-auto">
            <li className="nav-item"><NavLink className="nav-link" to="/" end>Home</NavLink></li>
            <li className="nav-item"><NavLink className="nav-link" to="/doctors">Find Doctors</NavLink></li>
            {user && <li className="nav-item"><NavLink className="nav-link" to="/app">Dashboard</NavLink></li>}
          </ul>
          <div className="d-flex align-items-center gap-2">
            {user ? (
              <>
                <Avatar name={user.name} src={user.avatar} size={34} />
                <span className="text-white small d-none d-lg-inline">{user.name}</span>
                <button className="btn btn-outline-light btn-sm" onClick={() => { logout(); navigate('/'); }}>Logout</button>
              </>
            ) : (
              <><Link className="btn btn-outline-light btn-sm" to="/login">Login</Link><Link className="btn btn-light btn-sm" to="/register">Register</Link></>
            )}
          </div>
        </div>
      </div>
    </nav>
  );
}
