// All timestamps are stored as ISO 8601 UTC. The store operates in
// Asia/Manila (UTC+8, no DST), so day boundaries and "late" checks are
// computed against Manila local time.

export const MANILA_OFFSET_MIN = 8 * 60;
export const LATE_GRACE_MIN = 5;

export function nowIso() {
  return new Date().toISOString();
}

/** 'YYYY-MM-DD' for a UTC instant, in Manila local time. */
export function manilaDate(iso) {
  const d = new Date(new Date(iso).getTime() + MANILA_OFFSET_MIN * 60000);
  return d.toISOString().slice(0, 10);
}

/** Minutes past midnight (Manila) for a UTC instant. */
export function manilaMinutes(iso) {
  const d = new Date(new Date(iso).getTime() + MANILA_OFFSET_MIN * 60000);
  return d.getUTCHours() * 60 + d.getUTCMinutes();
}

/** UTC instant for the start of a Manila calendar day ('YYYY-MM-DD'). */
export function manilaDayStartUtc(dateStr) {
  return new Date(`${dateStr}T00:00:00+08:00`).toISOString();
}

/** UTC instant for the end (exclusive) of a Manila calendar day. */
export function manilaDayEndUtc(dateStr) {
  const start = new Date(`${dateStr}T00:00:00+08:00`).getTime();
  return new Date(start + 24 * 3600 * 1000).toISOString();
}

/** Parse 'HH:MM' into minutes past midnight, or null. */
export function hhmmToMinutes(hhmm) {
  if (!hhmm || !/^\d{1,2}:\d{2}$/.test(hhmm)) return null;
  const [h, m] = hhmm.split(':').map(Number);
  return h * 60 + m;
}

/** True if a clock-in instant is late vs. a 'HH:MM' scheduled start. */
export function isLate(iso, shiftStart) {
  const sched = hhmmToMinutes(shiftStart);
  if (sched == null) return false;
  return manilaMinutes(iso) > sched + LATE_GRACE_MIN;
}
