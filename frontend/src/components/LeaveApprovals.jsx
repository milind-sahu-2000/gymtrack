import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { fmtDate } from '../services/format';

// Owner (receptionist, trainer, cleaner leave) and receptionist (trainer, cleaner leave).
export default function LeaveApprovals({ span = 'c-12' }) {
  const [items, setItems] = useState([]);
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');

  const load = () => api('/leave/requests').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function decide(item, approve) {
    setError(''); setMsg('');
    try {
      const data = await api('/leave/' + item.id + '/decide', { method: 'POST', body: { approve } });
      setMsg(data.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <section className={'panel ' + span}>
      <h2>Leave requests</h2>
      {error && <p className="error">{error}</p>}
      {msg && <p className="muted">{msg}</p>}
      {items.length === 0 ? <p className="muted">No leave requests.</p> : (
        <table>
          <thead><tr><th>Staff</th><th>Dates</th><th>Message</th><th>Status</th><th></th></tr></thead>
          <tbody>
            {items.map((l) => (
              <tr key={l.id}>
                <td>{l.full_name}<br /><span className="muted">{l.role}</span></td>
                <td>{fmtDate(l.start_date)} to {fmtDate(l.end_date)}</td>
                <td>{l.message}</td>
                <td><span className={'status ' + l.status}>{l.status}</span></td>
                <td className="actions">
                  {l.status === 'pending' && (
                    <>
                      <button className="link" onClick={() => decide(l, true)}>Approve</button>
                      <button className="link danger" onClick={() => decide(l, false)}>Decline</button>
                    </>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
