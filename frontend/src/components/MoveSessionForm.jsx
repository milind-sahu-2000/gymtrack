import { useState } from 'react';
import { api } from '../services/api';
import { today, fmtDate, range, plusHour } from '../services/format';

// Move one upcoming Personal Training session to another day or time (same trainer). Used by customers and the front desk.
export default function MoveSessionForm({ session, onDone, onCancel }) {
  const [form, setForm] = useState({
    new_date: session.session_date, new_start_time: session.start_time.slice(0, 5), new_end_time: session.end_time.slice(0, 5),
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const data = await api('/sessions/' + session.id + '/move', { method: 'POST', body: form });
      onDone(data.message);
    } catch (err) {
      setError(err.message);
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <p className="muted">Now: {fmtDate(session.session_date)}, {range(session.start_time, session.end_time)}</p>
      <div className="form-grid">
        <label>New date
          <input type="date" required min={today()} value={form.new_date} onChange={update('new_date')} />
        </label>
        <label>Start time
          <input type="time" required value={form.new_start_time}
            onChange={(e) => setForm({ ...form, new_start_time: e.target.value, new_end_time: plusHour(e.target.value) })} />
        </label>
        <label>End time
          <input type="time" required value={form.new_end_time} onChange={update('new_end_time')} />
        </label>
      </div>
      {error && <p className="error">{error}</p>}
      <div className="row">
        <button disabled={busy}>{busy ? 'Moving...' : 'Move session'}</button>
        <button type="button" className="link" onClick={onCancel}>Keep it as it is</button>
      </div>
    </form>
  );
}
