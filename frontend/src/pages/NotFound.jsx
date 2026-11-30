import { Link } from 'react-router-dom';
import EmptyState from '../components/ui/EmptyState';
export default function NotFound() {
  return <div className="container my-5"><EmptyState icon="bi-compass" title="404 - Page not found"><Link to="/">Go home</Link></EmptyState></div>;
}
