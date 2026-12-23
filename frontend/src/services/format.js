export const inr = (n) => '₹' + Number(n).toLocaleString('en-IN');
export const today = () => new Date().toLocaleDateString('en-CA');   // YYYY-MM-DD in the browser's timezone
export const fmtDate = (s) => s
  ? new Date(s + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' })
  : '';
export const hhmm = (t) => (t || '').slice(0, 5);
export const range = (a, b) => hhmm(a) + ' to ' + hhmm(b);
// "07:00" -> "08:00" (used to suggest an end time one hour after the start)
export const plusHour = (t) => {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  const total = Math.min(h * 60 + m + 60, 23 * 60 + 59);
  return String(Math.floor(total / 60)).padStart(2, '0') + ':' + String(total % 60).padStart(2, '0');
};
export const fmtMonth = (ym) => {   // "2026-09" -> "September 2026"
  const [y, m] = ym.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, 1)).toLocaleDateString('en-IN', { month: 'long', year: 'numeric', timeZone: 'UTC' });
};
export const dateOf = (ts) => (ts ? fmtDate(String(ts).slice(0, 10)) : '');   // "2026-10-01 10:20:00" -> "1 Oct 2026"
export const dateTime = (ts) => (ts ? fmtDate(String(ts).slice(0, 10)) + ', ' + String(ts).slice(11, 16) : '');
export const DAY_NAMES = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
// "1,2,3,4,5,6" -> "Mon to Sat";  "1,3,5" -> "Mon, Wed, Fri"
export const dayNames = (csv) => {
  const n = String(csv).split(',').map(Number).sort((a, b) => a - b);
  const run = n.length > 2 && n.every((d, i) => i === 0 || d === n[i - 1] + 1);
  return run ? `${DAY_NAMES[n[0] - 1]} to ${DAY_NAMES[n[n.length - 1] - 1]}` : n.map((d) => DAY_NAMES[d - 1]).join(', ');
};
// last day of a one-month booking that starts on `start` (1 Oct -> 31 Oct, 12 Oct -> 11 Nov)
export const monthEnd = (start) => {
  const [y, m, d] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m, d - 1)).toISOString().slice(0, 10);
};
// how many sessions a monthly booking starting on `start` has on the chosen weekdays (1 = Monday ... 7 = Sunday)
export const countSessions = (start, days) => {
  if (!start) return 0;
  let n = 0;
  const stop = new Date(monthEnd(start) + 'T00:00:00Z');
  for (const d = new Date(start + 'T00:00:00Z'); d <= stop; d.setUTCDate(d.getUTCDate() + 1)) if (days.includes(d.getUTCDay() || 7)) n += 1;
  return n;
};
