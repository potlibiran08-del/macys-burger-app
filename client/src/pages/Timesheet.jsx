import { useEffect, useState } from 'react';
import { api, fmtDateTime, manilaToday, isoToManilaLocal, manilaLocalToIso } from '../api.js';
import { useToast } from '../components/Toast.jsx';

const inputCls = 'w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none';

function EntryModal({ entry, employees, onClose, onSaved }) {
  const isEdit = Boolean(entry?.id);
  const [form, setForm] = useState({
    employee_id: entry?.employee_id || employees[0]?.id || '',
    type: entry?.type || 'IN',
    local: entry ? isoToManilaLocal(entry.timestamp) : `${manilaToday()}T10:30`,
    note: '',
  });
  const [error, setError] = useState('');
  const toast = useToast();

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      const body = { type: form.type, timestamp: manilaLocalToIso(form.local), note: form.note };
      if (isEdit) {
        await api(`/api/time-entries/${entry.id}`, { method: 'PUT', body });
      } else {
        await api('/api/time-entries', { method: 'POST', body: { ...body, employee_id: Number(form.employee_id) } });
      }
      toast(isEdit ? 'Entry updated (original kept in audit trail)' : 'Manual entry added');
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold text-stone-800">{isEdit ? `Edit entry — ${entry.employee_name}` : 'Add manual entry'}</h3>
        {error && <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="space-y-3">
          {!isEdit && (
            <label className="block text-sm">
              <span className="text-stone-600">Employee</span>
              <select value={form.employee_id} onChange={(e) => setForm({ ...form, employee_id: e.target.value })} className={inputCls}>
                {employees.map((e) => (
                  <option key={e.id} value={e.id}>{e.name}</option>
                ))}
              </select>
            </label>
          )}
          <label className="block text-sm">
            <span className="text-stone-600">Type</span>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputCls}>
              <option value="IN">Clock IN</option>
              <option value="OUT">Clock OUT</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Date & time (Manila)</span>
            <input type="datetime-local" required value={form.local} onChange={(e) => setForm({ ...form, local: e.target.value })} className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Note (required — why is this being {isEdit ? 'changed' : 'added'}?)</span>
            <input required value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. Forgot to clock out, confirmed with staff" className={inputCls} />
          </label>
        </div>
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onClose} className="rounded-xl px-4 py-2 text-sm font-medium text-stone-600 hover:bg-stone-100">Cancel</button>
          <button className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">Save</button>
        </div>
      </form>
    </div>
  );
}

export default function Timesheet() {
  const [from, setFrom] = useState(manilaToday());
  const [to, setTo] = useState(manilaToday());
  const [employeeId, setEmployeeId] = useState('');
  const [showVoided, setShowVoided] = useState(false);
  const [entries, setEntries] = useState([]);
  const [employees, setEmployees] = useState([]);
  const [modal, setModal] = useState(null); // null | {entry?}
  const [error, setError] = useState('');
  const toast = useToast();

  async function load() {
    try {
      const params = new URLSearchParams({ from, to });
      if (employeeId) params.set('employee_id', employeeId);
      setEntries(await api(`/api/time-entries?${params}`));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    api('/api/employees').then(setEmployees).catch(() => {});
  }, []);
  useEffect(() => {
    load();
  }, [from, to, employeeId]);

  async function voidEntry(entry) {
    const note = window.prompt(`Void this ${entry.type} entry for ${entry.employee_name}? Enter a reason (required):`);
    if (!note) return;
    try {
      await api(`/api/time-entries/${entry.id}`, { method: 'DELETE', body: { note } });
      toast('Entry voided (kept in audit trail)');
      load();
    } catch (err) {
      toast(err.message, 'error');
    }
  }

  const visible = showVoided ? entries : entries.filter((e) => !e.voided);

  return (
    <div>
      <div className="mb-4 flex flex-wrap items-end gap-3">
        <label className="text-sm">
          <span className="block text-stone-600">From</span>
          <input type="date" value={from} onChange={(e) => setFrom(e.target.value)} className={inputCls} />
        </label>
        <label className="text-sm">
          <span className="block text-stone-600">To</span>
          <input type="date" value={to} onChange={(e) => setTo(e.target.value)} className={inputCls} />
        </label>
        <label className="text-sm">
          <span className="block text-stone-600">Employee</span>
          <select value={employeeId} onChange={(e) => setEmployeeId(e.target.value)} className={inputCls}>
            <option value="">All</option>
            {employees.map((e) => (
              <option key={e.id} value={e.id}>{e.name}</option>
            ))}
          </select>
        </label>
        <label className="flex items-center gap-2 pb-2 text-sm text-stone-600">
          <input type="checkbox" checked={showVoided} onChange={(e) => setShowVoided(e.target.checked)} />
          Show voided (audit)
        </label>
        <button onClick={() => setModal({})} className="ml-auto rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">
          + Add manual entry
        </button>
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-100 px-4 py-3 text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3">Type</th>
              <th className="px-4 py-3">Time (Manila)</th>
              <th className="px-4 py-3">Source</th>
              <th className="px-4 py-3">Note</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {visible.length === 0 && (
              <tr><td colSpan={6} className="px-4 py-6 text-center text-stone-400">No entries in this range.</td></tr>
            )}
            {visible.map((e) => (
              <tr key={e.id} className={e.voided ? 'bg-stone-50 text-stone-400 line-through' : ''}>
                <td className="px-4 py-2 font-medium">{e.employee_name}</td>
                <td className="px-4 py-2">
                  <span className={`rounded-md px-2 py-0.5 text-xs font-semibold ${e.type === 'IN' ? 'bg-emerald-100 text-emerald-700' : 'bg-sky-100 text-sky-700'}`}>
                    {e.type}
                  </span>
                  {e.late && <span className="ml-1 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-700">LATE</span>}
                </td>
                <td className="px-4 py-2 tabular-nums">{fmtDateTime(e.timestamp)}</td>
                <td className="px-4 py-2">{e.source}</td>
                <td className="max-w-xs px-4 py-2 text-stone-500">
                  <span className="line-clamp-2">{e.voided ? e.void_note : e.note}</span>
                </td>
                <td className="px-4 py-2 text-right">
                  {!e.voided && (
                    <>
                      <button onClick={() => setModal({ entry: e })} className="mr-2 font-medium text-brand-600 hover:underline">Edit</button>
                      <button onClick={() => voidEntry(e)} className="font-medium text-red-600 hover:underline">Void</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {modal && (
        <EntryModal
          entry={modal.entry}
          employees={employees}
          onClose={() => setModal(null)}
          onSaved={() => {
            setModal(null);
            load();
          }}
        />
      )}
    </div>
  );
}
