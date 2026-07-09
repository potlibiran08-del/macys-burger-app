// Small fetch wrapper. Retries GETs once on network failure (store wifi is
// flaky) and clears the session on 401.

export function getToken() {
  return localStorage.getItem('owner_token');
}

export function setToken(token) {
  if (token) localStorage.setItem('owner_token', token);
  else localStorage.removeItem('owner_token');
}

export async function api(path, { method = 'GET', body, retry = method === 'GET' } = {}) {
  const headers = { 'Content-Type': 'application/json' };
  const token = getToken();
  if (token) headers.Authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(path, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch (err) {
    if (retry) {
      await new Promise((r) => setTimeout(r, 1500));
      return api(path, { method, body, retry: false });
    }
    throw new Error('Network problem — check the wifi and try again');
  }
  if (res.status === 401) {
    setToken(null);
    if (!path.startsWith('/api/auth')) window.location.href = '/login';
    throw new Error((await res.json().catch(() => ({}))).error || 'Login required');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  return data;
}

const MANILA = { timeZone: 'Asia/Manila' };

export function fmtTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleTimeString('en-PH', { ...MANILA, hour: 'numeric', minute: '2-digit' });
}

export function fmtDateTime(iso) {
  if (!iso) return '—';
  return new Date(iso).toLocaleString('en-PH', {
    ...MANILA,
    month: 'short',
    day: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
  });
}

export function fmtPeso(n) {
  return `₱${Number(n).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

/** Today's date (YYYY-MM-DD) in Manila. */
export function manilaToday() {
  const p = new Intl.DateTimeFormat('en-CA', { ...MANILA, year: 'numeric', month: '2-digit', day: '2-digit' });
  return p.format(new Date());
}

/** Convert a UTC ISO timestamp to a value for <input type="datetime-local"> in Manila time. */
export function isoToManilaLocal(iso) {
  const d = new Date(new Date(iso).getTime() + 8 * 3600 * 1000);
  return d.toISOString().slice(0, 16);
}

/** Convert a datetime-local value (Manila time) back to a UTC ISO string. */
export function manilaLocalToIso(local) {
  return new Date(`${local}:00+08:00`).toISOString();
}
