// Loyverse Back Office API client (https://api.loyverse.com/v1/).
// Set LOYVERSE_TOKEN in the server environment — never ship it to the client.
// Loyverse allows ~60 requests/minute, so every call retries with backoff
// on 429/5xx.

const BASE_URL = 'https://api.loyverse.com/v1';
const MAX_RETRIES = 4;

export function loyverseConfigured() {
  return Boolean(process.env.LOYVERSE_TOKEN);
}

async function request(path, params = {}) {
  const token = process.env.LOYVERSE_TOKEN;
  if (!token) throw new Error('LOYVERSE_TOKEN is not configured on the server');
  const url = new URL(BASE_URL + path);
  for (const [k, v] of Object.entries(params)) {
    if (v != null) url.searchParams.set(k, v);
  }
  let lastErr;
  for (let attempt = 0; attempt <= MAX_RETRIES; attempt++) {
    if (attempt > 0) {
      await new Promise((r) => setTimeout(r, 1000 * 2 ** (attempt - 1)));
    }
    try {
      const res = await fetch(url, { headers: { Authorization: `Bearer ${token}` } });
      if (res.status === 429 || res.status >= 500) {
        lastErr = new Error(`Loyverse ${res.status} on ${path}`);
        continue;
      }
      if (!res.ok) throw new Error(`Loyverse ${res.status} on ${path}: ${await res.text()}`);
      return await res.json();
    } catch (err) {
      lastErr = err;
      if (err.message.startsWith('Loyverse') && !/429|5\d\d/.test(err.message)) throw err;
    }
  }
  throw lastErr;
}

/** Fetch all employees from Loyverse (paginated via cursor). */
export async function fetchEmployees() {
  const employees = [];
  let cursor;
  do {
    const data = await request('/employees', { cursor, limit: 250 });
    employees.push(...(data.employees || []));
    cursor = data.cursor;
  } while (cursor);
  return employees;
}

/**
 * Fetch receipts created since a given ISO timestamp — the building block
 * for Phase 2 sale-deduction sync (map receipt line items through the
 * recipes table to deduct ingredients).
 */
export async function fetchReceiptsSince(sinceIso) {
  const receipts = [];
  let cursor;
  do {
    const data = await request('/receipts', { created_at_min: sinceIso, cursor, limit: 250 });
    receipts.push(...(data.receipts || []));
    cursor = data.cursor;
  } while (cursor);
  return receipts;
}
