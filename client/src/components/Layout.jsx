import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { api, setToken, getToken } from '../api.js';

const tabs = [
  { to: '/dashboard', label: 'Dashboard' },
  { to: '/timesheet', label: 'Timesheet' },
  { to: '/payroll', label: 'Payroll' },
  { to: '/inventory', label: 'Inventory' },
  { to: '/employees', label: 'Employees' },
];

export default function Layout() {
  const navigate = useNavigate();

  async function handleLogout() {
    try {
      await api('/api/auth/logout', { method: 'POST' });
    } catch {
      /* token may already be dead; clear it anyway */
    }
    setToken(null);
    navigate('/login');
  }

  return (
    <div className="min-h-screen bg-stone-100">
      <header className="bg-brand-600 text-white">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-4 py-3">
          <span className="text-lg font-bold">🍔 Macy's Burger</span>
          <div className="flex items-center gap-3 text-sm">
            <NavLink to="/kiosk" className="rounded-lg bg-brand-700 px-3 py-1.5 hover:bg-brand-500">
              Kiosk
            </NavLink>
            {getToken() && (
              <button onClick={handleLogout} className="rounded-lg px-3 py-1.5 hover:bg-brand-500">
                Log out
              </button>
            )}
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-2 pb-1">
          {tabs.map((t) => (
            <NavLink
              key={t.to}
              to={t.to}
              className={({ isActive }) =>
                `whitespace-nowrap rounded-t-lg px-4 py-2 text-sm font-medium ${
                  isActive ? 'bg-stone-100 text-brand-700' : 'text-orange-100 hover:bg-brand-500'
                }`
              }
            >
              {t.label}
            </NavLink>
          ))}
        </nav>
      </header>
      <main className="mx-auto max-w-5xl px-4 py-6">
        <Outlet />
      </main>
    </div>
  );
}
