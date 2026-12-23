import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { fmtDate } from '../services/format';

// Customer's own membership: plan, from and to dates, and whether it is still active.
export default function MembershipPanel() {
  const [data, setData] = useState(undefined);   // undefined = loading; { membership, trial_days_left }
  const [error, setError] = useState('');

  useEffect(() => { api('/me/membership').then(setData).catch((e) => setError(e.message)); }, []);

  return (
    <section className="panel c-5">
      <h2>My membership</h2>
      {error && <p className="error">{error}</p>}
      {data && !data.membership && (
        <div className="membership">
          <b>Free gym trial</b>
          <span>{data.trial_days_left} day{data.trial_days_left === 1 ? '' : 's'} left</span>
          <span className="status scheduled">Trial</span>
          <p className="muted">Ask the front desk to set up a membership before the trial ends, or your account will expire.</p>
        </div>
      )}
      {data && data.membership && (
        <div className="membership">
          <b>{data.membership.plan_name}</b>
          <span>From {fmtDate(data.membership.start_date)} to {fmtDate(data.membership.end_date)}</span>
          <span className={'status ' + (data.membership.active ? 'paid' : 'cancelled')}>
            {data.membership.active ? `Active, ${data.membership.days_left} days left` : 'Expired'}
          </span>
        </div>
      )}
    </section>
  );
}
