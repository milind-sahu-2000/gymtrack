import { useState } from 'react';
import { api } from '../services/api';
import { getSession } from '../services/auth';
import { TYPE_LABEL } from '../services/tickets';

const STAFF = ['receptionist', 'trainer', 'cleaner'];

// Raise a ticket. defaults can preselect the type and subject (used by the trainer "Complaint" button).
export default function NewTicketForm({ defaults = {}, onCreated }) {
  const role = getSession().role;
  const types = Object.keys(TYPE_LABEL).filter((t) => t !== 'salary' || STAFF.includes(role));   // salary tickets are for staff only
  const [form, setForm] = useState({ type: defaults.type || 'equipment', subject: defaults.subject || '', body: '', owner_only: false });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const forced = form.type === 'salary' || role === 'receptionist';   // these always go to the owner only
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const data = await api('/tickets', { method: 'POST', body: { ...form, owner_only: forced || form.owner_only } });
      setForm({ ...form, subject: '', body: '' });
      onCreated(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      <div className="form-grid">
        <label>What is it about?
          <select value={form.type} onChange={update('type')}>
            {types.map((t) => <option key={t} value={t}>{TYPE_LABEL[t]}</option>)}
          </select>
        </label>
        <label>Subject
          <input required maxLength={120} value={form.subject} onChange={update('subject')} placeholder="A short title" />
        </label>
      </div>
      <label>Message
        <textarea required rows={4} maxLength={1000} value={form.body} onChange={update('body')} placeholder="Tell us what happened" />
      </label>
      {forced
        ? <p className="muted note">This ticket will go to the owner only.</p>
        : (
          <label className="check">
            <input type="checkbox" checked={form.owner_only} onChange={(e) => setForm({ ...form, owner_only: e.target.checked })} />
            <span>Only the owner should see this<small>Use this for sensitive matters. The receptionist will not see it.</small></span>
          </label>
        )}
      {error && <p className="error">{error}</p>}
      <div className="row"><button disabled={busy}>{busy ? 'Sending...' : 'Raise ticket'}</button></div>
    </form>
  );
}
