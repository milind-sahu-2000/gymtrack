import { Routes, Route, Navigate } from 'react-router-dom';
import ProtectedRoute from './ProtectedRoute';
import { getSession, homeFor } from '../services/auth';
import Login from '../pages/Login';
import Owner from '../pages/Owner';
import Receptionist from '../pages/Receptionist';
import Trainer from '../pages/Trainer';
import Customer from '../pages/Customer';
import Cleaner from '../pages/Cleaner';
import PersonDetail from '../pages/PersonDetail';
import TrainersPage from '../pages/TrainersPage';
import InventoryPage from '../pages/InventoryPage';
import PaymentsPage from '../pages/PaymentsPage';
import SupportPage from '../pages/SupportPage';
import PeoplePage from '../pages/PeoplePage';
import ClientsPage from '../pages/ClientsPage';

const guard = (role, page) => <ProtectedRoute role={role}>{page}</ProtectedRoute>;

// Anything else goes to the user's own dashboard (or login)
function Home() {
  const session = getSession();
  return <Navigate to={session ? homeFor(session.role) : '/login'} replace />;
}

export default function AppRoutes() {
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/owner" element={guard('owner', <Owner />)} />
      <Route path="/receptionist" element={guard('receptionist', <Receptionist />)} />
      <Route path="/trainer" element={guard('trainer', <Trainer />)} />
      <Route path="/customer" element={guard('customer', <Customer />)} />
      <Route path="/cleaner" element={guard('cleaner', <Cleaner />)} />
      <Route path="/person/:id" element={<ProtectedRoute roles={['owner', 'receptionist']}><PersonDetail /></ProtectedRoute>} />
      <Route path="/trainers" element={<ProtectedRoute role="customer"><TrainersPage /></ProtectedRoute>} />
      <Route path="/inventory" element={<ProtectedRoute roles={['owner', 'receptionist', 'customer']}><InventoryPage /></ProtectedRoute>} />
      <Route path="/payments" element={<ProtectedRoute><PaymentsPage /></ProtectedRoute>} />
      <Route path="/support" element={<ProtectedRoute><SupportPage /></ProtectedRoute>} />
      <Route path="/people" element={<ProtectedRoute roles={['owner', 'receptionist']}><PeoplePage /></ProtectedRoute>} />
      <Route path="/clients" element={<ProtectedRoute role="trainer"><ClientsPage /></ProtectedRoute>} />
      <Route path="*" element={<Home />} />
    </Routes>
  );
}
