import { useState } from 'react';
import { api } from '../services/api';
import Modal from './Modal';

// "Password" card with a Change password button. The form asks for the current password, then the new one twice.
export default function ChangePassword() {
  const [open, setOpen] = useState(false);
  const [done, setDone] = useState('');
  const [form, setForm] = useState({ current: '', next: '', again: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });
  const close = () => { setOpen(false); setForm({ current: '', next: '', again: '' }); setError(''); };

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (form.next !== form.again) return setError('The two new passwords do not match');
    setBusy(true);
    try {
      const data = await api('/me/password', { method: 'POST', body: { current_password: form.current, new_password: form.next } });
      setDone(data.message + '. Use the new password the next time you log in.');
      close();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <section className="panel c-12">
        <div className="panel-head">
          <div>
            <h2>Password</h2>
            <p className="muted">Change the password you use to log in.</p>
            {done && <p className="ok-note">{done}</p>}
          </div>
          <button className="ghost" onClick={() => { setDone(''); setOpen(true); }}>Change password</button>
        </div>
      </section>

      {open && (
        <Modal title="Change password" onClose={close}>
          <form onSubmit={submit}>
            <label>Current password
              <input type="password" required autoComplete="current-password" value={form.current} onChange={update('current')} />
            </label>
            <label>New password (8 or more characters)
              <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.next} onChange={update('next')} />
            </label>
            <label>New password again
              <input type="password" required minLength={8} maxLength={72} autoComplete="new-password" value={form.again} onChange={update('again')} />
            </label>
            {error && <p className="error">{error}</p>}
            <div className="row">
              <button disabled={busy}>{busy ? 'Saving...' : 'Change password'}</button>
              <button type="button" className="link" onClick={close}>Cancel</button>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}
