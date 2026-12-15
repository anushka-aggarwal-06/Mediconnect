import { Navigate, Route, Routes } from 'react-router-dom';
import { ProtectedRoute, RoleGuard, RoleRedirect } from './ProtectedRoute';
import PublicLayout from '../components/layout/PublicLayout';
import DashboardLayout from '../components/layout/DashboardLayout';
import Home from '../pages/Home';
import DoctorsPage from '../pages/DoctorsPage';
import DoctorDetailPage from '../pages/DoctorDetailPage';
import LoginPage from '../pages/LoginPage';
import RegisterPage from '../pages/RegisterPage';
import NotFound from '../pages/NotFound';
import VideoConsult from '../pages/VideoConsult';
import VerifyPrescription from '../pages/VerifyPrescription';
import PatientRecords from '../pages/patient/PatientRecords';
import AdminAuditLogs from '../pages/admin/AdminAuditLogs';
import ProfilePage from '../pages/ProfilePage';
import PatientDashboard from '../pages/patient/PatientDashboard';
import PatientAppointments from '../pages/patient/PatientAppointments';
import PatientDocuments from '../pages/patient/PatientDocuments';
import DoctorDashboard from '../pages/doctor/DoctorDashboard';
import DoctorAppointments from '../pages/doctor/DoctorAppointments';
import DoctorAppointmentDetail from '../pages/doctor/DoctorAppointmentDetail';
import DoctorAvailability from '../pages/doctor/DoctorAvailability';
import DoctorProfile from '../pages/doctor/DoctorProfile';
import AdminDashboard from '../pages/admin/AdminDashboard';
import AdminDoctors from '../pages/admin/AdminDoctors';
import AdminUsers from '../pages/admin/AdminUsers';
import AdminAppointments from '../pages/admin/AdminAppointments';

// NESTED ROUTES: PublicLayout aur DashboardLayout parent hain, pages unke andar <Outlet /> me dikhte hain.
export default function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<Home />} />
        <Route path="doctors" element={<DoctorsPage />} />
        <Route path="doctors/:id" element={<DoctorDetailPage />} />
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="verify" element={<VerifyPrescription />} />
        <Route path="verify/:code" element={<VerifyPrescription />} />
      </Route>

      <Route path="/app" element={<ProtectedRoute><DashboardLayout /></ProtectedRoute>}>
        <Route index element={<RoleRedirect />} />
        <Route path="consult/:id" element={<VideoConsult />} />
        <Route path="patient" element={<RoleGuard role="patient" />}>
          <Route index element={<PatientDashboard />} />
          <Route path="appointments" element={<PatientAppointments />} />
          <Route path="documents" element={<PatientDocuments />} />
          <Route path="records" element={<PatientRecords />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="doctor" element={<RoleGuard role="doctor" />}>
          <Route index element={<DoctorDashboard />} />
          <Route path="appointments" element={<DoctorAppointments />} />
          <Route path="appointments/:id" element={<DoctorAppointmentDetail />} />
          <Route path="availability" element={<DoctorAvailability />} />
          <Route path="profile" element={<DoctorProfile />} />
        </Route>
        <Route path="admin" element={<RoleGuard role="admin" />}>
          <Route index element={<AdminDashboard />} />
          <Route path="doctors" element={<AdminDoctors />} />
          <Route path="users" element={<AdminUsers />} />
          <Route path="appointments" element={<AdminAppointments />} />
          <Route path="audit" element={<AdminAuditLogs />} />
          <Route path="profile" element={<ProfilePage />} />
        </Route>
        <Route path="*" element={<Navigate to="/app" replace />} />
      </Route>
      <Route path="*" element={<NotFound />} />
    </Routes>
  );
}
