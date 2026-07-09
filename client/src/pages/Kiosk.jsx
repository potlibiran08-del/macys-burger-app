import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, fmtTime } from '../api.js';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', 'clear', '0', 'del'];

export default function Kiosk() {
  const [pin, setPin] = useState('');
  const [who, setWho] = useState(null); // { name, role, clocked_in, last_event }
  const [result, setResult] = useState(null); // confirmation after clocking
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [clock, setClock] = useState(new Date());
  const resetTimer = useRef();

  useEffect(() => {
    const t = setInterval(() => setClock(new Date()), 1000);
    return () => clearInterval(t);
  }, []);

  function resetSoon(ms = 6000) {
    clearTimeout(resetTimer.current);
    resetTimer.current = setTimeout(reset, ms);
  }

  function reset() {
    clearTimeout(resetTimer.current);
    setPin('');
    setWho(null);
    setResult(null);
    setError('');
  }

  async function identify(fullPin) {
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/clock/identify', { method: 'POST', body: { pin: fullPin } });
      setWho({ ...data, pin: fullPin });
      resetSoon(15000);
    } catch (err) {
      setError(err.message);
      setPin('');
      resetSoon();
    } finally {
      setBusy(false);
    }
  }

  function press(key) {
    if (busy || who || result) return;
    setError('');
    if (key === 'clear') return setPin('');
    if (key === 'del') return setPin((p) => p.slice(0, -1));
    const next = (pin + key).slice(0, 4);
    setPin(next);
    if (next.length === 4) identify(next);
  }

  async function doClock(type) {
    setBusy(true);
    setError('');
    try {
      const data = await api('/api/clock', { method: 'POST', body: { pin: who.pin, type } });
      setWho(null);
      setResult(data);
      resetSoon();
    } catch (err) {
      setError(err.message);
      resetSoon();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex min-h-screen flex-col items-center bg-stone-900 px-4 py-6 text-white">
      <div className="mb-2 text-center">
        <h1 className="text-2xl font-bold text-orange-400">🍔 Macy's Burger</h1>
        <p className="text-4xl font-mono font-semibold tabular-nums">
          {clock.toLocaleTimeString('en-PH', { timeZone: 'Asia/Manila', hour: 'numeric', minute: '2-digit', second: '2-digit' })}
        </p>
        <p className="text-sm text-stone-400">
          {clock.toLocaleDateString('en-PH', { timeZone: 'Asia/Manila', weekday: 'long', month: 'long', day: 'numeric' })}
        </p>
      </div>

      {error && <div className="mb-3 w-full max-w-sm rounded-xl bg-red-600 px-4 py-3 text-center font-medium">{error}</div>}

      {result ? (
        <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-4 text-center">
          <div className={`rounded-2xl px-8 py-6 ${result.type === 'IN' ? 'bg-emerald-600' : 'bg-sky-600'}`}>
            <p className="text-3xl font-bold">{result.name}</p>
            <p className="mt-1 text-xl">
              Clocked {result.type === 'IN' ? 'IN' : 'OUT'} at {fmtTime(result.timestamp)}
            </p>
            {result.late && <p className="mt-2 rounded-lg bg-amber-500 px-3 py-1 font-semibold">⚠ Late clock-in</p>}
            {result.shift_hours != null && <p className="mt-2 text-lg">Shift: {result.shift_hours} hrs</p>}
          </div>
          <button onClick={reset} className="rounded-xl bg-stone-700 px-6 py-3 text-lg font-medium active:bg-stone-600">
            Done
          </button>
        </div>
      ) : who ? (
        <div className="flex w-full max-w-sm flex-1 flex-col items-center justify-center gap-5 text-center">
          <div>
            <p className="text-3xl font-bold">{who.name}</p>
            {who.role && <p className="text-stone-400">{who.role}</p>}
            <p className="mt-1 text-sm text-stone-400">
              {who.clocked_in
                ? `Clocked in since ${fmtTime(who.last_event.timestamp)}`
                : who.last_event
                  ? `Last clock-out: ${fmtTime(who.last_event.timestamp)}`
                  : 'No previous entries'}
            </p>
          </div>
          <div className="grid w-full grid-cols-1 gap-3">
            <button
              disabled={busy || who.clocked_in}
              onClick={() => doClock('IN')}
              className="rounded-2xl bg-emerald-600 py-6 text-2xl font-bold active:bg-emerald-500 disabled:opacity-30"
            >
              CLOCK IN
            </button>
            <button
              disabled={busy || !who.clocked_in}
              onClick={() => doClock('OUT')}
              className="rounded-2xl bg-sky-600 py-6 text-2xl font-bold active:bg-sky-500 disabled:opacity-30"
            >
              CLOCK OUT
            </button>
          </div>
          <button onClick={reset} className="text-stone-400 underline">
            Cancel
          </button>
        </div>
      ) : (
        <div className="flex w-full max-w-xs flex-1 flex-col justify-center">
          <p className="mb-3 text-center text-lg text-stone-300">Enter your 4-digit PIN</p>
          <div className="mb-5 flex justify-center gap-3">
            {[0, 1, 2, 3].map((i) => (
              <span
                key={i}
                className={`h-5 w-5 rounded-full border-2 ${i < pin.length ? 'border-orange-400 bg-orange-400' : 'border-stone-500'}`}
              />
            ))}
          </div>
          <div className="grid grid-cols-3 gap-3">
            {KEYS.map((k) => (
              <button
                key={k}
                onClick={() => press(k)}
                className={`rounded-2xl py-5 text-2xl font-semibold active:bg-stone-600 ${
                  k === 'clear' || k === 'del' ? 'bg-stone-800 text-base text-stone-300' : 'bg-stone-700'
                }`}
              >
                {k === 'clear' ? 'Clear' : k === 'del' ? '⌫' : k}
              </button>
            ))}
          </div>
        </div>
      )}

      <Link to="/login" className="mt-4 text-sm text-stone-500 underline">
        Owner login
      </Link>
    </div>
  );
}
