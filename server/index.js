import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { db } from './db.js';
import { login, logout, requireOwner } from './auth.js';
import { payrollSummary, payrollCsv, pairEntries } from './payroll.js';
import {
  nowIso,
  manilaDate,
  manilaDayStartUtc,
  manilaDayEndUtc,
  manilaMinutes,
  hhmmToMinutes,
  isLate,
  LATE_GRACE_MIN,
} from './time.js';
import { loyverseConfigured, fetchEmployees } from './loyverse.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
app.use(express.json());

const PIN_RE = /^\d{4}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM_RE = /^\d{1,2}:\d{2}$/;

function bad(res, msg) {
  return res.status(400).json({ error: msg });
}

// ---------------------------------------------------------------- auth
app.post('/api/auth/login', (req, res) => {
  const token = login(req.body?.password);
  if (!token) return res.status(401).json({ error: 'Wrong password' });
  res.json({ token });
});

app.post('/api/auth/logout', requireOwner, (req, res) => {
  logout(req.ownerToken);
  res.json({ ok: true });
});

// ---------------------------------------------------------- employees
app.get('/api/employees', requireOwner, (req, res) => {
  const rows = db
    .prepare('SELECT * FROM employees WHERE active = 1 ORDER BY name')
    .all();
  res.json(rows);
});

function validateEmployee(body, res, { forUpdate = false, id = null } = {}) {
  const { name, pin, hourly_rate, shift_start, shift_end } = body;
  if (!forUpdate || name !== undefined) {
    if (!name || !String(name).trim()) return bad(res, 'Name is required'), null;
  }
  if (!forUpdate || pin !== undefined) {
    if (!PIN_RE.test(String(pin ?? ''))) return bad(res, 'PIN must be exactly 4 digits'), null;
    const clash = db
      .prepare('SELECT id FROM employees WHERE pin = ? AND active = 1 AND id IS NOT ?')
      .get(String(pin), id);
    if (clash) return bad(res, 'That PIN is already in use by another employee'), null;
  }
  if (hourly_rate !== undefined && (isNaN(Number(hourly_rate)) || Number(hourly_rate) < 0)) {
    return bad(res, 'Hourly rate must be a non-negative number'), null;
  }
  for (const [label, v] of [['Shift start', shift_start], ['Shift end', shift_end]]) {
    if (v != null && v !== '' && !HHMM_RE.test(v)) return bad(res, `${label} must be HH:MM`), null;
  }
  return true;
}

app.post('/api/employees', requireOwner, (req, res) => {
  if (!validateEmployee(req.body, res)) return;
  const b = req.body;
  const info = db
    .prepare(
      `INSERT INTO employees (name, role, hourly_rate, pin, shift_start, shift_end, loyverse_id)
       VALUES (?, ?, ?, ?, ?, ?, ?)`
    )
    .run(
      String(b.name).trim(),
      String(b.role || '').trim(),
      Number(b.hourly_rate || 0),
      String(b.pin),
      b.shift_start || null,
      b.shift_end || null,
      b.loyverse_id || null
    );
  res.json(db.prepare('SELECT * FROM employees WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/employees/:id', requireOwner, (req, res) => {
  const id = Number(req.params.id);
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(id);
  if (!emp) return res.status(404).json({ error: 'Employee not found' });
  if (!validateEmployee(req.body, res, { forUpdate: true, id })) return;
  const b = req.body;
  db.prepare(
    `UPDATE employees SET name = ?, role = ?, hourly_rate = ?, pin = ?,
       shift_start = ?, shift_end = ?, active = ? WHERE id = ?`
  ).run(
    b.name !== undefined ? String(b.name).trim() : emp.name,
    b.role !== undefined ? String(b.role).trim() : emp.role,
    b.hourly_rate !== undefined ? Number(b.hourly_rate) : emp.hourly_rate,
    b.pin !== undefined ? String(b.pin) : emp.pin,
    b.shift_start !== undefined ? b.shift_start || null : emp.shift_start,
    b.shift_end !== undefined ? b.shift_end || null : emp.shift_end,
    b.active !== undefined ? (b.active ? 1 : 0) : emp.active,
    id
  );
  res.json(db.prepare('SELECT * FROM employees WHERE id = ?').get(id));
});

// Deactivate (soft delete) so history stays intact.
app.delete('/api/employees/:id', requireOwner, (req, res) => {
  const info = db.prepare('UPDATE employees SET active = 0 WHERE id = ?').run(req.params.id);
  if (!info.changes) return res.status(404).json({ error: 'Employee not found' });
  res.json({ ok: true });
});

// --------------------------------------------------------- kiosk clock
function employeeByPin(pin) {
  if (!PIN_RE.test(String(pin ?? ''))) return null;
  return db.prepare('SELECT * FROM employees WHERE pin = ? AND active = 1').get(String(pin));
}

function lastEntry(employeeId) {
  return db
    .prepare(
      'SELECT * FROM time_entries WHERE employee_id = ? AND voided = 0 ORDER BY timestamp DESC, id DESC LIMIT 1'
    )
    .get(employeeId);
}

// Step 1 on the kiosk: identify who this PIN belongs to and their state.
app.post('/api/clock/identify', (req, res) => {
  const emp = employeeByPin(req.body?.pin);
  if (!emp) return res.status(404).json({ error: 'PIN not recognized' });
  const last = lastEntry(emp.id);
  res.json({
    name: emp.name,
    role: emp.role,
    clocked_in: last?.type === 'IN',
    last_event: last ? { type: last.type, timestamp: last.timestamp } : null,
  });
});

// Step 2: record the clock event.
app.post('/api/clock', (req, res) => {
  const emp = employeeByPin(req.body?.pin);
  if (!emp) return res.status(404).json({ error: 'PIN not recognized' });
  const type = req.body?.type;
  if (type !== 'IN' && type !== 'OUT') return bad(res, 'type must be IN or OUT');

  const last = lastEntry(emp.id);
  const currentlyIn = last?.type === 'IN';
  if (type === 'IN' && currentlyIn) return bad(res, `${emp.name} is already clocked in`);
  if (type === 'OUT' && !currentlyIn) return bad(res, `${emp.name} is not clocked in`);

  const ts = nowIso();
  db.prepare(
    "INSERT INTO time_entries (employee_id, type, timestamp, source) VALUES (?, ?, ?, 'system')"
  ).run(emp.id, type, ts);

  let shiftHours = null;
  if (type === 'OUT' && last) {
    shiftHours = Math.round(((new Date(ts) - new Date(last.timestamp)) / 3600000) * 100) / 100;
  }
  res.json({
    name: emp.name,
    type,
    timestamp: ts,
    late: type === 'IN' ? isLate(ts, emp.shift_start) : false,
    shift_hours: shiftHours,
  });
});

// -------------------------------------------------------- time entries
app.get('/api/time-entries', requireOwner, (req, res) => {
  const { from, to, employee_id } = req.query;
  if (!DATE_RE.test(from || '') || !DATE_RE.test(to || '')) {
    return bad(res, 'from and to (YYYY-MM-DD) are required');
  }
  let sql = `
    SELECT te.*, e.name AS employee_name, e.shift_start
    FROM time_entries te JOIN employees e ON e.id = te.employee_id
    WHERE te.timestamp >= ? AND te.timestamp < ?`;
  const params = [manilaDayStartUtc(from), manilaDayEndUtc(to)];
  if (employee_id) {
    sql += ' AND te.employee_id = ?';
    params.push(Number(employee_id));
  }
  sql += ' ORDER BY te.timestamp DESC, te.id DESC';
  const rows = db.prepare(sql).all(...params).map((r) => ({
    ...r,
    late: r.type === 'IN' && !r.voided ? isLate(r.timestamp, r.shift_start) : false,
  }));
  res.json(rows);
});

// Owner adds a missed entry manually. A note is required for the audit trail.
app.post('/api/time-entries', requireOwner, (req, res) => {
  const { employee_id, type, timestamp, note } = req.body || {};
  const emp = db.prepare('SELECT * FROM employees WHERE id = ?').get(Number(employee_id));
  if (!emp) return bad(res, 'Unknown employee');
  if (type !== 'IN' && type !== 'OUT') return bad(res, 'type must be IN or OUT');
  if (!timestamp || isNaN(Date.parse(timestamp))) return bad(res, 'Valid timestamp is required');
  if (!note || !String(note).trim()) return bad(res, 'A note is required for manual entries');
  const info = db
    .prepare(
      "INSERT INTO time_entries (employee_id, type, timestamp, source, note) VALUES (?, ?, ?, 'manual', ?)"
    )
    .run(emp.id, type, new Date(timestamp).toISOString(), String(note).trim());
  res.json(db.prepare('SELECT * FROM time_entries WHERE id = ?').get(info.lastInsertRowid));
});

// Owner "edits" an entry: the original is voided (kept for audit) and a
// replacement manual entry is inserted, linked via edited_from_id.
app.put('/api/time-entries/:id', requireOwner, (req, res) => {
  const original = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id);
  if (!original) return res.status(404).json({ error: 'Entry not found' });
  if (original.voided) return bad(res, 'This entry was already voided');
  const { type, timestamp, note } = req.body || {};
  if (!note || !String(note).trim()) return bad(res, 'A note is required when editing an entry');
  const newType = type ?? original.type;
  if (newType !== 'IN' && newType !== 'OUT') return bad(res, 'type must be IN or OUT');
  const newTs = timestamp ?? original.timestamp;
  if (isNaN(Date.parse(newTs))) return bad(res, 'Valid timestamp is required');

  const replacement = db.transaction(() => {
    db.prepare('UPDATE time_entries SET voided = 1, void_note = ? WHERE id = ?').run(
      `Edited by owner: ${String(note).trim()}`,
      original.id
    );
    const info = db
      .prepare(
        `INSERT INTO time_entries (employee_id, type, timestamp, source, note, edited_from_id)
         VALUES (?, ?, ?, 'manual', ?, ?)`
      )
      .run(original.employee_id, newType, new Date(newTs).toISOString(), String(note).trim(), original.id);
    return db.prepare('SELECT * FROM time_entries WHERE id = ?').get(info.lastInsertRowid);
  })();
  res.json(replacement);
});

// Void (soft delete) an entry, note required.
app.delete('/api/time-entries/:id', requireOwner, (req, res) => {
  const original = db.prepare('SELECT * FROM time_entries WHERE id = ?').get(req.params.id);
  if (!original) return res.status(404).json({ error: 'Entry not found' });
  if (original.voided) return bad(res, 'Already voided');
  const note = req.body?.note;
  if (!note || !String(note).trim()) return bad(res, 'A note is required to void an entry');
  db.prepare('UPDATE time_entries SET voided = 1, void_note = ? WHERE id = ?').run(
    `Voided by owner: ${String(note).trim()}`,
    original.id
  );
  res.json({ ok: true });
});

// ------------------------------------------------------------ payroll
app.get('/api/payroll', requireOwner, (req, res) => {
  const { from, to } = req.query;
  if (!DATE_RE.test(from || '') || !DATE_RE.test(to || '')) {
    return bad(res, 'from and to (YYYY-MM-DD) are required');
  }
  res.json({ from, to, rows: payrollSummary(from, to) });
});

app.get('/api/payroll.csv', requireOwner, (req, res) => {
  const { from, to } = req.query;
  if (!DATE_RE.test(from || '') || !DATE_RE.test(to || '')) {
    return bad(res, 'from and to (YYYY-MM-DD) are required');
  }
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="payroll_${from}_${to}.csv"`);
  res.send(payrollCsv(from, to));
});

// ---------------------------------------------------------- dashboard
app.get('/api/dashboard', requireOwner, (req, res) => {
  const now = nowIso();
  const today = manilaDate(now);
  const dayStart = manilaDayStartUtc(today);
  const dayEnd = manilaDayEndUtc(today);
  const employees = db.prepare('SELECT * FROM employees WHERE active = 1 ORDER BY name').all();
  const entriesStmt = db.prepare(`
    SELECT * FROM time_entries
    WHERE employee_id = ? AND voided = 0 AND timestamp >= ? AND timestamp < ?
    ORDER BY timestamp
  `);
  const nowMin = manilaMinutes(now);

  const clockedIn = [];
  const todayRows = [];
  const noShows = [];
  for (const emp of employees) {
    const entries = entriesStmt.all(emp.id, dayStart, dayEnd);
    const { segments, openIn } = pairEntries(entries);
    let hours = segments.reduce((s, seg) => s + seg.hours, 0);
    if (openIn) {
      hours += (new Date(now) - new Date(openIn.timestamp)) / 3600000;
      clockedIn.push({
        employee_id: emp.id,
        name: emp.name,
        role: emp.role,
        since: openIn.timestamp,
        late: isLate(openIn.timestamp, emp.shift_start),
      });
    }
    const firstIn = entries.find((e) => e.type === 'IN');
    const sched = hhmmToMinutes(emp.shift_start);
    if (!firstIn && sched != null && nowMin > sched + LATE_GRACE_MIN) {
      noShows.push({ employee_id: emp.id, name: emp.name, shift_start: emp.shift_start });
    }
    todayRows.push({
      employee_id: emp.id,
      name: emp.name,
      hours: Math.round(hours * 100) / 100,
      first_in: firstIn?.timestamp || null,
      late: firstIn ? isLate(firstIn.timestamp, emp.shift_start) : false,
      shift_start: emp.shift_start,
    });
  }

  const lowStock = db
    .prepare(
      'SELECT id, name, unit, current_qty, reorder_threshold FROM inventory_items WHERE active = 1 AND current_qty < reorder_threshold ORDER BY name'
    )
    .all();

  res.json({ date: today, clocked_in: clockedIn, today: todayRows, no_shows: noShows, low_stock: lowStock });
});

// ---------------------------------------------------------- inventory
// The stock list is readable without owner login so the kitchen tablet can
// see it; movements require a staff PIN so every change is attributed.
app.get('/api/inventory', (req, res) => {
  const rows = db
    .prepare('SELECT * FROM inventory_items WHERE active = 1 ORDER BY name')
    .all()
    .map((r) => ({ ...r, low: r.current_qty < r.reorder_threshold }));
  res.json(rows);
});

app.post('/api/inventory', requireOwner, (req, res) => {
  const { name, unit, current_qty, reorder_threshold } = req.body || {};
  if (!name || !String(name).trim()) return bad(res, 'Name is required');
  if (!unit || !String(unit).trim()) return bad(res, 'Unit is required (e.g. kg, pc, pack)');
  const info = db
    .prepare(
      'INSERT INTO inventory_items (name, unit, current_qty, reorder_threshold) VALUES (?, ?, ?, ?)'
    )
    .run(String(name).trim(), String(unit).trim(), Number(current_qty || 0), Number(reorder_threshold || 0));
  res.json(db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(info.lastInsertRowid));
});

app.put('/api/inventory/:id', requireOwner, (req, res) => {
  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const b = req.body || {};
  db.prepare(
    'UPDATE inventory_items SET name = ?, unit = ?, reorder_threshold = ?, active = ? WHERE id = ?'
  ).run(
    b.name !== undefined ? String(b.name).trim() : item.name,
    b.unit !== undefined ? String(b.unit).trim() : item.unit,
    b.reorder_threshold !== undefined ? Number(b.reorder_threshold) : item.reorder_threshold,
    b.active !== undefined ? (b.active ? 1 : 0) : item.active,
    item.id
  );
  res.json(db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(item.id));
});

const MOVEMENT_SIGNS = { received: 1, waste: -1, adjustment: 1, sale_deduction: -1 };

app.post('/api/inventory/:id/movements', (req, res) => {
  const item = db.prepare('SELECT * FROM inventory_items WHERE id = ? AND active = 1').get(req.params.id);
  if (!item) return res.status(404).json({ error: 'Item not found' });
  const { type, qty, note, pin } = req.body || {};
  if (!(type in MOVEMENT_SIGNS)) return bad(res, 'type must be received, waste or adjustment');
  const emp = employeeByPin(pin);
  if (!emp) return bad(res, 'Enter your 4-digit PIN so the movement is attributed to you');
  const q = Number(qty);
  if (isNaN(q) || q === 0) return bad(res, 'Quantity must be a non-zero number');
  if (type !== 'adjustment' && q < 0) return bad(res, 'Quantity must be positive (use adjustment for corrections)');
  const change = type === 'adjustment' ? q : Math.abs(q) * MOVEMENT_SIGNS[type];

  const result = db.transaction(() => {
    db.prepare('UPDATE inventory_items SET current_qty = current_qty + ? WHERE id = ?').run(change, item.id);
    const info = db
      .prepare(
        `INSERT INTO stock_movements (item_id, type, qty, qty_change, employee_id, note, timestamp)
         VALUES (?, ?, ?, ?, ?, ?, ?)`
      )
      .run(item.id, type, q, change, emp.id, String(note || '').trim(), nowIso());
    return {
      movement: db.prepare('SELECT * FROM stock_movements WHERE id = ?').get(info.lastInsertRowid),
      item: db.prepare('SELECT * FROM inventory_items WHERE id = ?').get(item.id),
    };
  })();
  res.json({ ...result, logged_by: emp.name });
});

app.get('/api/inventory/:id/movements', requireOwner, (req, res) => {
  const rows = db
    .prepare(
      `SELECT sm.*, e.name AS employee_name FROM stock_movements sm
       LEFT JOIN employees e ON e.id = sm.employee_id
       WHERE sm.item_id = ? ORDER BY sm.timestamp DESC LIMIT 100`
    )
    .all(req.params.id);
  res.json(rows);
});

// ------------------------------------------------------------ loyverse
app.get('/api/loyverse/status', requireOwner, (req, res) => {
  res.json({ configured: loyverseConfigured() });
});

// Pull the Loyverse staff list and import anyone not already present
// (matched by loyverse_id, then by name). Imported staff get no PIN yet —
// the owner assigns PINs and rates on the Employees page.
app.post('/api/loyverse/import-employees', requireOwner, async (req, res) => {
  try {
    const remote = await fetchEmployees();
    const existing = db.prepare('SELECT id, name, loyverse_id FROM employees').all();
    let imported = 0;
    for (const r of remote) {
      const match = existing.find(
        (e) => e.loyverse_id === r.id || e.name.toLowerCase() === (r.name || '').toLowerCase()
      );
      if (match) {
        if (!match.loyverse_id) {
          db.prepare('UPDATE employees SET loyverse_id = ? WHERE id = ?').run(r.id, match.id);
        }
        continue;
      }
      // Placeholder PIN 0000 + inactive until the owner sets a real PIN.
      db.prepare(
        "INSERT INTO employees (name, role, pin, active, loyverse_id) VALUES (?, '', '0000', 0, ?)"
      ).run(r.name || 'Unnamed', r.id);
      imported++;
    }
    res.json({ fetched: remote.length, imported });
  } catch (err) {
    res.status(502).json({ error: err.message });
  }
});

// ------------------------------------------------------ static client
const distDir = path.join(__dirname, '..', 'client', 'dist');
app.use(express.static(distDir));
app.get(/^\/(?!api\/).*/, (req, res) => {
  res.sendFile(path.join(distDir, 'index.html'), (err) => {
    if (err) res.status(404).send('Client not built yet — run: npm run build');
  });
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Macy's Burger app listening on http://localhost:${PORT}`);
});
