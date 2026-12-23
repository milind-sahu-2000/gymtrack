import { useState } from 'react';
import { api } from '../services/api';
import { today, fmtDate } from '../services/format';

const MONTHS = { Monthly: 1, Quarterly: 3, 'Half-yearly': 6, Yearly: 12 };

// Last day of the plan, counting from the start date (e.g. Monthly from 1 Oct ends 31 Oct).
function endFor(start, plan) {
  const [y, m, d] = start.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1 + MONTHS[plan], d - 1)).toISOString().slice(0, 10);
}

// Front desk / owner: set or change a customer's membership.
export default function MembershipForm({ userId, membership, trialDaysLeft, onSaved, onRestart }) {
  const [form, setForm] = useState(membership
    ? { plan_name: membership.plan_name, start_date: membership.start_date, end_date: membership.end_date }
    : { plan_name: 'Monthly', start_date: today(), end_date: endFor(today(), 'Monthly') });
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  // Picking a plan or start date fills in the end date; it can still be edited by hand.
  function change(field, value) {
    const next = { ...form, [field]: value };
    if ((field === 'plan_name' || field === 'start_date') && next.start_date) next.end_date = endFor(next.start_date, next.plan_name);
    setForm(next);
  }

  async function restart() {
    setMsg(''); setError('');
    try {
      await onRestart();
      setMsg('Free trial restarted for 3 days');
    } catch (err) {
      setError(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      await api('/people/' + userId + '/membership', { method: 'PUT', body: form });
      setMsg('Membership saved');
      onSaved();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel c-5">
      <h2>Membership</h2>
      {membership
        ? <p className="muted">Current: {membership.plan_name}, {fmtDate(membership.start_date)} to {fmtDate(membership.end_date)} ({membership.active ? 'active' : 'expired'})</p>
        : trialDaysLeft > 0
          ? <p className="muted">Free gym trial: {trialDaysLeft} day{trialDaysLeft === 1 ? '' : 's'} left. Saving a membership below ends the trial and keeps the account.</p>
          : (
            <div className="trial-ended">
              <p className="error">Free trial ended. This account cannot log in until a membership is saved or the trial is restarted.</p>
              <button type="button" className="ghost" onClick={restart}>Restart 3-day trial</button>
            </div>
          )}
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>Plan
            <select value={form.plan_name} onChange={(e) => change('plan_name', e.target.value)}>
              {Object.keys(MONTHS).map((p) => <option key={p}>{p}</option>)}
            </select>
          </label>
          <label>From
            <input type="date" required value={form.start_date} onChange={(e) => change('start_date', e.target.value)} />
          </label>
          <label>To
            <input type="date" required value={form.end_date} onChange={(e) => change('end_date', e.target.value)} />
          </label>
        </div>
        {error && <p className="error">{error}</p>}
        {msg && <p className="muted">{msg}</p>}
        <div className="row"><button>Save membership</button></div>
      </form>
    </section>
  );
}
