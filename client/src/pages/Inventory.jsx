import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { useToast } from '../components/Toast.jsx';

const inputCls = 'w-full rounded-lg border border-stone-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none';

function MovementModal({ item, onClose, onSaved }) {
  const [form, setForm] = useState({ type: 'received', qty: '', note: '', pin: '' });
  const [error, setError] = useState('');
  const toast = useToast();

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      const res = await api(`/api/inventory/${item.id}/movements`, { method: 'POST', body: form });
      toast(`${item.name}: now ${res.item.current_qty} ${res.item.unit} (logged by ${res.logged_by})`);
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <h3 className="mb-1 text-lg font-bold text-stone-800">Stock movement — {item.name}</h3>
        <p className="mb-4 text-sm text-stone-500">Current: {item.current_qty} {item.unit}</p>
        {error && <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-stone-600">Type</span>
            <select value={form.type} onChange={(e) => setForm({ ...form, type: e.target.value })} className={inputCls}>
              <option value="received">Received (adds stock)</option>
              <option value="waste">Waste / spoilage (removes stock)</option>
              <option value="adjustment">Adjustment (+/- correction)</option>
            </select>
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Quantity ({item.unit}){form.type === 'adjustment' ? ' — use negative to subtract' : ''}</span>
            <input type="number" step="any" required value={form.qty} onChange={(e) => setForm({ ...form, qty: e.target.value })} className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Note</span>
            <input value={form.note} onChange={(e) => setForm({ ...form, note: e.target.value })} placeholder="e.g. delivery from supplier" className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Your 4-digit PIN</span>
            <input type="password" inputMode="numeric" maxLength={4} required value={form.pin} onChange={(e) => setForm({ ...form, pin: e.target.value })} className={inputCls} />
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

function ItemModal({ item, onClose, onSaved }) {
  const isEdit = Boolean(item?.id);
  const [form, setForm] = useState({
    name: item?.name || '',
    unit: item?.unit || 'pc',
    current_qty: item?.current_qty ?? 0,
    reorder_threshold: item?.reorder_threshold ?? 0,
  });
  const [error, setError] = useState('');

  async function save(e) {
    e.preventDefault();
    setError('');
    try {
      if (isEdit) {
        await api(`/api/inventory/${item.id}`, { method: 'PUT', body: { name: form.name, unit: form.unit, reorder_threshold: Number(form.reorder_threshold) } });
      } else {
        await api('/api/inventory', { method: 'POST', body: { ...form, current_qty: Number(form.current_qty), reorder_threshold: Number(form.reorder_threshold) } });
      }
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/40 px-4">
      <form onSubmit={save} className="w-full max-w-md rounded-2xl bg-white p-5 shadow-xl">
        <h3 className="mb-4 text-lg font-bold text-stone-800">{isEdit ? 'Edit item' : 'New inventory item'}</h3>
        {error && <p className="mb-3 rounded-lg bg-red-100 px-3 py-2 text-sm text-red-700">{error}</p>}
        <div className="space-y-3">
          <label className="block text-sm">
            <span className="text-stone-600">Name</span>
            <input required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} className={inputCls} />
          </label>
          <label className="block text-sm">
            <span className="text-stone-600">Unit (pc, kg, L, pack…)</span>
            <input required value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })} className={inputCls} />
          </label>
          {!isEdit && (
            <label className="block text-sm">
              <span className="text-stone-600">Starting quantity</span>
              <input type="number" step="any" value={form.current_qty} onChange={(e) => setForm({ ...form, current_qty: e.target.value })} className={inputCls} />
            </label>
          )}
          <label className="block text-sm">
            <span className="text-stone-600">Reorder threshold (alert when below)</span>
            <input type="number" step="any" value={form.reorder_threshold} onChange={(e) => setForm({ ...form, reorder_threshold: e.target.value })} className={inputCls} />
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

export default function Inventory() {
  const [items, setItems] = useState([]);
  const [movement, setMovement] = useState(null);
  const [itemModal, setItemModal] = useState(null); // false-y | {} | {item}
  const [error, setError] = useState('');

  async function load() {
    try {
      setItems(await api('/api/inventory'));
      setError('');
    } catch (err) {
      setError(err.message);
    }
  }

  useEffect(() => {
    load();
  }, []);

  const lowCount = items.filter((i) => i.low).length;

  return (
    <div>
      <div className="mb-4 flex items-center justify-between">
        <p className="text-sm text-stone-600">
          {items.length} items{lowCount > 0 && <span className="ml-2 rounded-md bg-red-100 px-2 py-0.5 font-semibold text-red-700">{lowCount} low</span>}
        </p>
        <button onClick={() => setItemModal({})} className="rounded-xl bg-brand-600 px-4 py-2 text-sm font-semibold text-white active:bg-brand-700">
          + New item
        </button>
      </div>

      {error && <p className="mb-3 rounded-xl bg-red-100 px-4 py-3 text-red-700">{error}</p>}

      <div className="overflow-x-auto rounded-2xl bg-white shadow-sm">
        <table className="w-full text-sm">
          <thead className="bg-stone-50 text-left text-xs uppercase tracking-wide text-stone-500">
            <tr>
              <th className="px-4 py-3">Item</th>
              <th className="px-4 py-3 text-right">Qty</th>
              <th className="px-4 py-3 text-right">Reorder at</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-stone-100">
            {items.map((i) => (
              <tr key={i.id} className={i.low ? 'bg-red-50' : ''}>
                <td className="px-4 py-2">
                  <span className="font-medium text-stone-800">{i.name}</span>
                  {i.low && <span className="ml-2 rounded-md bg-red-100 px-2 py-0.5 text-xs font-semibold text-red-700">LOW</span>}
                </td>
                <td className={`px-4 py-2 text-right font-semibold tabular-nums ${i.low ? 'text-red-600' : 'text-stone-800'}`}>
                  {i.current_qty} {i.unit}
                </td>
                <td className="px-4 py-2 text-right tabular-nums text-stone-500">
                  {i.reorder_threshold} {i.unit}
                </td>
                <td className="px-4 py-2 text-right">
                  <button onClick={() => setMovement(i)} className="mr-2 font-medium text-brand-600 hover:underline">+ Movement</button>
                  <button onClick={() => setItemModal({ item: i })} className="font-medium text-stone-500 hover:underline">Edit</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {movement && (
        <MovementModal item={movement} onClose={() => setMovement(null)} onSaved={() => { setMovement(null); load(); }} />
      )}
      {itemModal && (
        <ItemModal item={itemModal.item} onClose={() => setItemModal(null)} onSaved={() => { setItemModal(null); load(); }} />
      )}
    </div>
  );
}
