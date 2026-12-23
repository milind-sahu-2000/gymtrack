import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { fmtDate } from '../services/format';

const VIEWS = [['soon', 'Expiring this week'], ['expired', 'Recently expired'], ['trials', 'Free trials ending']];
const EMPTY = {
  soon: 'No memberships end in the next 7 days.',
  expired: 'No memberships expired in the last 7 days.',
  trials: 'No free trials end in the next 2 days.',
};
const when = (d) => (d === 0 ? 'today' : d === 1 ? 'tomorrow' : d === -1 ? 'yesterday' : d > 1 ? `in ${d} days` : `${-d} days ago`);

// Front desk (owner and receptionist): the members to call about renewing.
export default function ExpiringMemberships() {
  const [data, setData] = useState(null);
  const [view, setView] = useState('soon');
  const [error, setError] = useState('');

  useEffect(() => { api('/memberships/expiring').then(setData).catch((e) => setError(e.message)); }, []);
  if (!data) return error ? <p className="error c-12">{error}</p> : null;

  const rows = data[view];
  return (
    <section className="panel c-12">
      <div className="panel-head">
        <h2>Renewals to follow up</h2>
        <div className="chips">
          {VIEWS.map(([key, label]) => (
            <button key={key} className={'chip' + (view === key ? ' on' : '')} onClick={() => setView(key)}>{label} ({data[key].length})</button>
          ))}
        </div>
      </div>
      {rows.length === 0 ? <p className="muted">{EMPTY[view]}</p> : (
        <div className="scroll-list">
          <table>
            <thead><tr><th>Customer</th><th>Phone</th><th>Plan</th><th>Ends</th><th>When</th><th></th></tr></thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td><b>{r.full_name}</b></td>
                  <td>{r.phone ? <a href={'tel:' + r.phone}>{r.phone}</a> : 'Not set'}</td>
                  <td>{r.plan_name}</td>
                  <td>{fmtDate(r.ends)}</td>
                  <td><span className={'status ' + (r.days < 0 ? 'cancelled' : r.days <= 2 ? 'pending' : 'scheduled')}>{when(r.days)}</span></td>
                  <td className="actions"><Link to={'/person/' + r.id}>View profile</Link></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
