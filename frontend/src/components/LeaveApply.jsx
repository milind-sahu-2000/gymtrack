import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { today, fmtDate } from '../services/format';

const EMPTY = { start_date: '', end_date: '', message: '' };

// Staff (receptionist, trainer, cleaner): apply for leave and see the answers.
export default function LeaveApply() {
  const [mine, setMine] = useState([]);
  const [form, setForm] = useState(EMPTY);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/leave/mine').then(setMine).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setMsg(''); setError('');
    try {
      await api('/leave', { method: 'POST', body: form });
      setForm(EMPTY);
      setMsg('Leave request sent');
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <section className="panel c-7">
        <h2>My leave</h2>
        {mine.length === 0 ? <p className="muted">No leave requests yet.</p> : (
          <table>
            <thead><tr><th>From</th><th>To</th><th>Message</th><th>Status</th></tr></thead>
            <tbody>
              {mine.map((l) => (
                <tr key={l.id}>
                  <td>{fmtDate(l.start_date)}</td><td>{fmtDate(l.end_date)}</td><td>{l.message}</td>
                  <td><span className={'status ' + l.status}>{l.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel c-5">
        <h2>Apply for leave</h2>
        <form onSubmit={submit}>
          <label>From
            <input type="date" required min={today()} value={form.start_date} onChange={update('start_date')} />
          </label>
          <label>To
            <input type="date" required min={form.start_date || today()} value={form.end_date} onChange={update('end_date')} />
          </label>
          <label>Message
            <textarea required maxLength={300} rows={3} value={form.message} onChange={update('message')} />
          </label>
          {error && <p className="error">{error}</p>}
          {msg && <p className="muted">{msg}</p>}
          <button>Send request</button>
        </form>
      </section>
    </>
  );
}
