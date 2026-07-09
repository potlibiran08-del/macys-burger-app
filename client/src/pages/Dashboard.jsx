import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtTime } from '../api.js';

function Card({ title, children, tone = 'white' }) {
  const tones = {
    white: 'bg-white',
    warn: 'bg-amber-50 border border-amber-200',
    alert: 'bg-red-50 border border-red-200',
  };
  return (
    <section className={`rounded-2xl p-4 shadow-sm ${tones[tone]}`}>
      <h2 className="mb-3 text-sm font-semibold uppercase tracking-wide text-stone-500">{title}</h2>
      {children}
    </section>
  );
}

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  async function load() {
    try {
      setData(await api('/api/dashboard'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
    const t = setInterval(load, 60000);
    return () => clearInterval(t);
  }, []);

  if (error) return <p className="rounded-xl bg-red-100 px-4 py-3 text-red-700">{error}</p>;
  if (!data) return <p className="text-stone-500">Loading…</p>;

  const working = data.today.filter((r) => r.hours > 0 || r.first_in);

  return (
    <div className="grid gap-4 md:grid-cols-2">
      <Card title={`On shift now (${data.clocked_in.length})`}>
        {data.clocked_in.length === 0 ? (
          <p className="text-stone-400">Nobody is clocked in.</p>
        ) : (
          <ul className="divide-y divide-stone-100">
            {data.clocked_in.map((p) => (
              <li key={p.employee_id} className="flex items-center justify-between py-2">
                <div>
                  <p className="font-medium text-stone-800">{p.name}</p>
                  <p className="text-sm text-stone-500">{p.role}</p>
                </div>
                <div className="text-right text-sm">
                  <p className="text-stone-600">since {fmtTime(p.since)}</p>
                  {p.late && <span className="rounded-md bg-amber-100 px-2 py-0.5 text-xs font-semibold text-amber-700">LATE</span>}
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Today's hours" >
        {working.length === 0 ? (
          <p className="text-stone-400">No shifts logged today yet.</p>
        ) : (
          <table className="w-full text-sm">
            <tbody className="divide-y divide-stone-100">
              {working.map((r) => (
                <tr key={r.employee_id}>
                  <td className="py-2 font-medium text-stone-800">{r.name}</td>
                  <td className="py-2 text-stone-500">
                    in {fmtTime(r.first_in)}
                    {r.late && <span className="ml-2 rounded-md bg-amber-100 px-1.5 py-0.5 text-xs font-semibold text-amber-700">LATE</span>}
                  </td>
                  <td className="py-2 text-right font-semibold tabular-nums">{r.hours.toFixed(2)} h</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </Card>

      {data.no_shows.length > 0 && (
        <Card title="Not yet clocked in (past shift start)" tone="warn">
          <ul className="space-y-1 text-sm">
            {data.no_shows.map((p) => (
              <li key={p.employee_id} className="flex justify-between">
                <span className="font-medium text-stone-800">{p.name}</span>
                <span className="text-stone-500">shift starts {p.shift_start}</span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {data.low_stock.length > 0 && (
        <Card title={`Low stock (${data.low_stock.length})`} tone="alert">
          <ul className="space-y-1 text-sm">
            {data.low_stock.map((i) => (
              <li key={i.id} className="flex justify-between">
                <span className="font-medium text-stone-800">{i.name}</span>
                <span className="font-semibold text-red-600 tabular-nums">
                  {i.current_qty} / {i.reorder_threshold} {i.unit}
                </span>
              </li>
            ))}
          </ul>
          <Link to="/inventory" className="mt-3 inline-block text-sm font-medium text-brand-600 underline">
            Go to inventory →
          </Link>
        </Card>
      )}
    </div>
  );
}
