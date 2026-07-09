import { useEffect, useState } from 'react';
import { api, fmtPeso } from '../api.js';
import { useToast } from '../components/Toast.jsx';

const inputCls = 'w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none';

function EmployeeModal({ employee, onClose, onSaved }) {
  const isEdit = Boolean(employee?.id);
  const [form, setForm] = useState({
    name: employee?.name || '',
    role: employee?.role || '',
    hourly_rate: employee?.hourly_rate ?? '',
    pin: employee?.pin || '',
    shift_start: employee?.shift_start || '',
    shift_end: employee?.shift_end || '',
  });
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      const body = { ...form, hourly_rate: Number(form.hourly_rate || 0) };
      if (isEdit) await api(`/api/employees/${employee.id}`, { method: 'PUT', body });
      else await api('/api/employees', { method: 'POST', body });
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold text-stone-800">{isEdit ? 'Edit employee' : 'New employee'}</h3>
        {error && <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-stone-600">Name</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-stone-600">Role</span>
              <input value={form.role} onChange={(e) => setForm({ ...form, role: e.target.value })} placeholder="Cook, Cashier…" className={inputCls} />
            </label>
            <label className="block text-sm">
              <span className="text-stone-600">Hourly rate (₱)</span>
              <input type="number" step="any" min="0" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })} className={inputCls} />
            </label>
          </div>
          <label className="block text-sm">
            <span className="text-stone-600">4-digit PIN (used to clock in)</span>
            <input required inputMode="numeric" pattern="\d{4}" maxLength={4} value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value.replace(/\D/g, '') })} className={inputCls} />
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="block text-sm">
              <span className="text-stone-600">Shift start</span>
              <input type="time" value={form.shift_start} onChange={(e) => setForm({ ...form, shift_start: e.target.value })} className={inputCls} />
            </label>
            <label className="block text-sm">
              <span className="text-stone-600">Shift end</span>
              <input type="time" value={form.shift_end} onChange={(e) => setForm({ ...form, shift_end: e.target.value })} className={inputCls} />
            </label>
          </div>
          <p className="text-xs text-stone-500">Shift times drive the late / no-show flags. Leave blank for flexible schedules.</p>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">Cancel</button>
          <button className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">Save</button>
        </div>
      </form>
    </div>
  );
}

export default function Employees() {
  const [employees, setEmployees] = useState([]);
  const [modal, setModal] = useState(null);
  const [loyverse, setLoyverse] = useState({ configured: false });
  const [error, setError] = useState('');
  const toast = useToast();

  async function load() {
    try {
      setEmployees(await api('/api/employees'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    api('/api/loyverse/status').then(setLoyverse).catch(() => {});
  }, []);

  async function deactivate(emp) {
    if (!window.confirm(`Deactivate ${emp.name}? Their history is kept, but they can no longer clock in.`)) return;
    try {
      await api(`/api/employees/${emp.id}`, { method: 'DELETE' });
      toast(`${emp.name} deactivated`);
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  async function importFromLoyverse() {
    try {
      const res = await api('/api/loyverse/import-employees', { method: 'POST' });
      toast(`Loyverse: ${res.fetched} staff found, ${res.imported} imported (set their PINs to activate)`);
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <p className="text-sm text-stone-600">{employees.length} active employees</p>
        <div className="flex gap-2">
          {loyverse.configured && (
            <button onClick={importFromLoyverse} className="rounded-xl border border-brand-600 px-4 py-2 text-sm font-semibold text-brand-600 hover:bg-brand-50">
              Import from Loyverse
            </button>
          )}
          <button onClick={() => setModal({})} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">
            + New employee
          </button>
        </div>
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-100 px-4 py-3 text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Name</th>
              <th className="px-4 py-3">Role</th>
              <th className="px-4 py-3">PIN</th>
              <th className="px-4 py-3 text-right">Rate/hr</th>
              <th className="px-4 py-3">Shift</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {employees.map((e) => (
              <tr key={e.id}>
                <td className="px-4 py-2 font-medium text-stone-800">{e.name}</td>
                <td className="px-4 py-2 text-stone-500">{e.role || '—'}</td>
                <td className="px-4 py-2 font-mono">{e.pin}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtPeso(e.hourly_rate)}</td>
                <td className="px-4 py-2 text-stone-500">{e.shift_start ? `${e.shift_start}–${e.shift_end || '?'}` : 'Flexible'}</td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => setModal({ employee: e })} className="mr-2 font-medium text-brand-600 hover:underline">Edit</button>
                  <button onClick={() => deactivate(e)} className="font-medium text-red-600 hover:underline">Deactivate</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <EmployeeModal employee={modal.employee} onClose={() => setModal(null)} onSaved={() => { setModal(null); load(); }} />
      )}
    </div>
  );
}
