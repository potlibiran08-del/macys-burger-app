import { db } from './db.js';
import { manilaDayStartUtc, manilaDayEndUtc, manilaDate } from './time.js';

const fmt = new Intl.DateTimeFormat('en-PH', {
  timeZone: 'Asia/Manila',
  month: 'short',
  day: 'numeric',
  hour: 'numeric',
  minute: '2-digit',
});
const manila = (iso) => fmt.format(new Date(iso));

/**
 * Pair IN/OUT entries chronologically into worked segments.
 * Returns { segments: [{in, out, hours}], anomalies: [string], openIn: entry|null }.
 * An IN without a following OUT is left open (counted as 0 hours here);
 * an OUT without a preceding IN is reported as an anomaly.
 */
export function pairEntries(entries) {
  const segments = [];
  const anomalies = [];
  let openIn = null;
  for (const e of entries) {
    if (e.type === 'IN') {
      if (openIn) {
        anomalies.push(`Clock-in at ${manila(openIn.timestamp)} has no clock-out (followed by another clock-in)`);
      }
      openIn = e;
    } else {
      if (!openIn) {
        anomalies.push(`Clock-out at ${manila(e.timestamp)} has no matching clock-in`);
        continue;
      }
      const hours = (new Date(e.timestamp) - new Date(openIn.timestamp)) / 3600000;
      segments.push({ in: openIn, out: e, hours });
      openIn = null;
    }
  }
  return { segments, anomalies, openIn };
}

/**
 * Payroll summary for a Manila-local date range (inclusive).
 * Returns one row per active employee with paired hours and gross pay.
 */
export function payrollSummary(fromDate, toDate) {
  const fromUtc = manilaDayStartUtc(fromDate);
  const toUtc = manilaDayEndUtc(toDate);
  const employees = db.prepare('SELECT * FROM employees WHERE active = 1 ORDER BY name').all();
  const entriesStmt = db.prepare(`
    SELECT * FROM time_entries
    WHERE employee_id = ? AND voided = 0 AND timestamp >= ? AND timestamp < ?
    ORDER BY timestamp
  `);

  return employees.map((emp) => {
    const entries = entriesStmt.all(emp.id, fromUtc, toUtc);
    const { segments, anomalies, openIn } = pairEntries(entries);
    if (openIn) {
      anomalies.push(`Open clock-in at ${manila(openIn.timestamp)} (no clock-out yet) — not counted`);
    }
    const hours = segments.reduce((s, seg) => s + seg.hours, 0);
    const daysWorked = new Set(segments.map((s) => manilaDate(s.in.timestamp))).size;
    return {
      employee_id: emp.id,
      name: emp.name,
      role: emp.role,
      hourly_rate: emp.hourly_rate,
      hours: Math.round(hours * 100) / 100,
      days_worked: daysWorked,
      gross_pay: Math.round(hours * emp.hourly_rate * 100) / 100,
      anomalies,
    };
  });
}

export function payrollCsv(fromDate, toDate) {
  const rows = payrollSummary(fromDate, toDate);
  const esc = (v) => `"${String(v).replaceAll('"', '""')}"`;
  const lines = [
    ['Employee', 'Role', 'Days Worked', 'Hours', 'Hourly Rate (PHP)', 'Gross Pay (PHP)', 'Notes'].map(esc).join(','),
    ...rows.map((r) =>
      [r.name, r.role, r.days_worked, r.hours.toFixed(2), r.hourly_rate.toFixed(2), r.gross_pay.toFixed(2), r.anomalies.join('; ')]
        .map(esc)
        .join(',')
    ),
  ];
  return lines.join('\r\n') + '\r\n';
}
