import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { inr, dateOf } from '../services/format';
import Receipt from './Receipt';

// Owner and receptionist: cash payments a customer chose to pay at the desk. Pressing "Got the cash" confirms the money
// was received (the membership starts, or the Personal Training booking is marked paid). hideWhenEmpty keeps dashboards tidy.
export default function CashApprovals({ hideWhenEmpty = false, onChange }) {
  const [items, setItems] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');
  const [receipt, setReceipt] = useState(null);   // opens right after cash is confirmed, so it can be printed for the customer

  const load = () => api('/payments/cash/pending').then(setItems).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  async function act(item, what) {
    if (what === 'confirm' && !window.confirm(`Confirm that you received ${inr(item.amount)} in cash from ${item.full_name}?`)) return;
    setError(''); setMsg('');
    try {
      const data = await api(`/payments/cash/${item.reference}/${what}`, { method: 'POST' });
      setMsg(data.message);
      if (what === 'confirm') setReceipt(item.reference);
      load();
      if (onChange) onChange();
    } catch (err) {
      setError(err.message);
    }
  }

  if (items === null) return error ? <p className="error c-12">{error}</p> : null;
  if (hideWhenEmpty && items.length === 0 && !msg && !error) return null;

  return (
    <section className="panel c-12">
      <h2>Cash payments to confirm</h2>
      {error && <p className="error">{error}</p>}
      {msg && <p className="ok-note">{msg}</p>}
      {items.length === 0 ? <p className="muted">No cash payments are waiting.</p> : (
        <table>
          <thead><tr><th>Customer</th><th>For</th><th className="num">Amount</th><th>Code</th><th>Requested</th><th></th></tr></thead>
          <tbody>
            {items.map((i) => (
              <tr key={i.reference}>
                <td><b>{i.full_name}</b></td>
                <td>{i.description}</td>
                <td className="num">{inr(i.amount)}</td>
                <td className="mono">{i.reference}</td>
                <td>{dateOf(i.created_at)}</td>
                <td className="actions">
                  <button className="btn small" onClick={() => act(i, 'confirm')}>Got the cash</button>
                  <button className="link danger" onClick={() => act(i, 'decline')}>Decline</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {receipt && <Receipt reference={receipt} onClose={() => setReceipt(null)} />}
    </section>
  );
}
