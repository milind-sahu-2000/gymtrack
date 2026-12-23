import { useState } from 'react';
import { api } from '../services/api';
import { today, fmtDate, range, plusHour } from '../services/format';

// Trainer asks to move one Personal Training session. The customer has to approve it.
export default function RescheduleForm({ session, onDone, onCancel }) {
  const [form, setForm] = useState({ new_date: '', new_start_time: '', new_end_time: '', message: '' });
  const [error, setError] = useState('');
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/trainer/sessions/' + session.id + '/reschedule', { method: 'POST', body: form });
      onDone();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className="panel c-12">
      <h2>Request a time change</h2>
      <p className="muted">
        {session.customer_name}, now {fmtDate(session.session_date)}, {range(session.start_time, session.end_time)}.
        They will see your request and can approve or decline it.
      </p>
      <form onSubmit={submit}>
        <div className="form-grid">
          <label>New date
            <input type="date" required min={today()} value={form.new_date} onChange={update('new_date')} />
          </label>
          <label>New start
            <input type="time" required value={form.new_start_time}
              onChange={(e) => setForm({ ...form, new_start_time: e.target.value, new_end_time: plusHour(e.target.value) })} />
          </label>
          <label>New end
            <input type="time" required value={form.new_end_time} onChange={update('new_end_time')} />
          </label>
        </div>
        <label>Reason
          <textarea required maxLength={200} rows={2} value={form.message} onChange={update('message')} />
        </label>
        {error && <p className="error">{error}</p>}
        <div className="row">
          <button>Send request</button>
          <button type="button" className="link" onClick={onCancel}>Cancel</button>
        </div>
      </form>
    </section>
  );
}
