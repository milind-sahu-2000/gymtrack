import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../services/api';
import { saveSession, homeFor } from '../services/auth';

export default function Login() {
  const navigate = useNavigate();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function handleSubmit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const data = await api('/login', { method: 'POST', body: { email, password } });
      saveSession(data);           // token + role + email + name
      navigate(homeFor(data.role));
    } catch (err) {
      setError(err.status === 401 ? 'Invalid credentials' : err.status === 403 || err.status === 503 ? err.message : 'Could not sign in. Is the backend running?');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="login">
      <aside className="login-art">
        <h1>GymTrack</h1>
        <p>Sign in to see today's sessions, your pay and your profile.</p>
      </aside>
      <main className="login-form">
        <h2>Sign in</h2>
        <form onSubmit={handleSubmit}>
          <label>Email
            <input type="email" required autoComplete="username" value={email} onChange={(e) => setEmail(e.target.value)} />
          </label>
          <label>Password
            <input type="password" required autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} />
          </label>
          {error && <p className="error">{error}</p>}
          <button disabled={busy}>{busy ? 'Signing in...' : 'Sign in'}</button>
        </form>
      </main>
    </div>
  );
}
