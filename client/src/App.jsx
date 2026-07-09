import { Navigate, Route, Routes } from 'react-router-dom';
import { ToastProvider } from './components/Toast.jsx';
import Layout from './components/Layout.jsx';
import Kiosk from './pages/Kiosk.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Timesheet from './pages/Timesheet.jsx';
import Payroll from './pages/Payroll.jsx';
import Inventory from './pages/Inventory.jsx';
import Employees from './pages/Employees.jsx';
import { getToken } from './api.js';

function RequireOwner({ children }) {
  if (!getToken()) return <Navigate to="/login" replace />;
  return children;
}

export default function App() {
  return (
    <ToastProvider>
      <Routes>
        <Route path="/" element={<Navigate to="/kiosk" replace />} />
        <Route path="/kiosk" element={<Kiosk />} />
        <Route path="/login" element={<Login />} />
        <Route
          element={
            <RequireOwner>
              <Layout />
            </RequireOwner>
          }
        >
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/timesheet" element={<Timesheet />} />
          <Route path="/payroll" element={<Payroll />} />
          <Route path="/inventory" element={<Inventory />} />
          <Route path="/employees" element={<Employees />} />
        </Route>
        <Route path="*" element={<Navigate to="/kiosk" replace />} />
      </Routes>
    </ToastProvider>
  );
}
