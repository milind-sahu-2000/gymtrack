import { useState } from 'react';
import { api } from '../services/api';

const ALL_ROLES = ['customer', 'trainer', 'receptionist', 'cleaner', 'owner'];

// Owner-only form to create a new user.
// roles = which roles this person may create (owner: all, receptionist: customer, trainer, cleaner)
export default function AddUserForm({ onAdded, roles = ALL_ROLES }) {
  const empty = { full_name: '', email: '', password: '', role: roles[0] };
  const [form, setForm] = useState(empty);
  const [error, setError] = useState('');

  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError('');
    try {
      await api('/users', { method: 'POST', body: form });
      setForm(empty);
      onAdded();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <form onSubmit={submit}>
      <label>Full name
        <input required value={form.full_name} onChange={update('full_name')} />
      </label>
      <label>Email
        <input type="email" required value={form.email} onChange={update('email')} />
      </label>
      <label>Password (8+ chars)
        <input type="password" required minLength={8} value={form.password} onChange={update('password')} />
      </label>
      {roles.length > 1 && (
        <label>Role
          <select value={form.role} onChange={update('role')}>
            {roles.map((r) => <option key={r} value={r}>{r}</option>)}
          </select>
        </label>
      )}
      {error && <p className="error">{error}</p>}
      <button>Add user</button>
    </form>
  );
}
