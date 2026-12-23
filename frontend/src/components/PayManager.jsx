import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { inr } from '../services/format';

const EMPTY = { period: '', amount: '', status: 'pending' };

// Owner only: see a person's pay history, add a month, or change an existing one.
export default function PayManager({ userId, role }) {
  const [rows, setRows] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/owner/people/' + userId + '/payments').then(setRows).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [userId]);

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      await api('/owner/payments', { method: 'PUT', body: { user_id: userId, ...form, amount: Number(form.amount) } });
      setForm(EMPTY);
      setMsg('Saved');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <section className="panel c-7">
        <h2>{role === 'customer' ? 'Membership payments' : 'Salary'}</h2>
        {rows.length === 0 ? <p className="muted">No records yet.</p> : (
          <table>
            <thead><tr><th>Month</th><th>Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {rows.map((p) => (
                <tr key={p.id}>
                  <td>{p.period}</td><td>{inr(p.amount)}</td>
                  <td><span className={'status ' + p.status}>{p.status}</span></td>
                  <td><button className="link" onClick={() => setForm({ period: p.period, amount: String(p.amount), status: p.status })}>Change</button></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel c-5">
        <h2>Add or change pay</h2>
        <p className="muted">Saving a month that already exists changes it.</p>
        <form onSubmit={submit}>
          <label>Month
            <input type="month" required value={form.period} onChange={(e) => setForm({ ...form, period: e.target.value })} />
          </label>
          <label>Amount (₹)
            <input type="number" required min="0" step="any" value={form.amount} onChange={(e) => setForm({ ...form, amount: e.target.value })} />
          </label>
          <label>Status
            <select value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value })}>
              <option value="pending">pending</option>
              <option value="paid">paid</option>
            </select>
          </label>
          {error && <p className="error">{error}</p>}
          {msg && <p className="muted">{msg}</p>}
          <button>Save pay</button>
        </form>
      </section>
    </>
  );
}
