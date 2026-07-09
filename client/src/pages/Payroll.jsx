import { useEffect, useState } from 'react';
import { api, fmtPeso, manilaToday, getToken } from '../api.js';

const inputCls = 'rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none';

function weekAgo() {
  const d = new Date(Date.now() - 6 * 24 * 3600 * 1000 + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 10);
}

export default function Payroll() {
  const [from, setFrom] = useState(weekAgo());
  const [to, setTo] = useState(manilaToday());
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      setData(await api(`/api/payroll?from=${from}&to=${to}`));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, [from, to]);

  async function downloadCsv() {
    const res = await fetch(`/api/payroll.csv?from=${from}&to=${to}`, {
      headers: { Authorization: `Bearer ${getToken()}` },
    });
    const blob = await res.blob();
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `payroll_${from}_${to}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  const rows = data?.rows || [];
  const total = rows.reduce((s, r) => s + r.gross_pay, 0);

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
        <button onClick={downloadCsv} className="ml-auto rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">
          ⬇ Export CSV
        </button>
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-100 px-4 py-3 text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Employee</th>
              <th className="px-4 py-3 text-right">Days</th>
              <th className="px-4 py-3 text-right">Hours</th>
              <th className="px-4 py-3 text-right">Rate/hr</th>
              <th className="px-4 py-3 text-right">Gross pay</th>
              <th className="px-4 py-3">Flags</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {rows.map((r) => (
              <tr key={r.employee_id}>
                <td className="px-4 py-2">
                  <p className="font-medium text-stone-800">{r.name}</p>
                  <p className="text-xs text-stone-400">{r.role}</p>
                </td>
                <td className="px-4 py-2 text-right tabular-nums">{r.days_worked}</td>
                <td className="px-4 py-2 text-right tabular-nums">{r.hours.toFixed(2)}</td>
                <td className="px-4 py-2 text-right tabular-nums">{fmtPeso(r.hourly_rate)}</td>
                <td className="px-4 py-2 text-right font-semibold tabular-nums">{fmtPeso(r.gross_pay)}</td>
                <td className="max-w-xs px-4 py-2 text-xs text-amber-700">
                  {r.hourly_rate === 0 && r.hours > 0 && <p>⚠ No hourly rate set — edit on Employees page</p>}
                  {r.anomalies.map((a, i) => (
                    <p key={i}>⚠ {a}</p>
                  ))}
                </td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-stone-200 bg-stone-50 font-bold text-stone-800">
              <td className="px-4 py-3">Total</td>
              <td />
              <td className="px-4 py-3 text-right tabular-nums">{rows.reduce((s, r) => s + r.hours, 0).toFixed(2)}</td>
              <td />
              <td className="px-4 py-3 text-right tabular-nums">{fmtPeso(total)}</td>
              <td />
            </tr>
          </tfoot>
        </table>
      </div>
      <p className="mt-3 text-xs text-stone-500">
        Gross pay = paired hours × hourly rate. Open or mismatched clock entries are flagged and not counted — fix them on the Timesheet page.
      </p>
    </div>
  );
}
