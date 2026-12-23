import { fmtDate, range } from '../services/format';

// Table of Personal Training sessions. A long list scrolls inside its card and keeps the column titles in view. actions(session) can return buttons for a last column.
export default function SessionList({ sessions, showTrainer, showCustomer, actions, empty }) {
  if (!sessions.length) return <p className="muted">{empty || 'Nothing scheduled.'}</p>;
  return (
    <div className="scroll-list">
    <table>
      <thead>
        <tr>
          <th>Date</th><th>Time</th>
          {showCustomer && <th>Customer</th>}
          {showTrainer && <th>Trainer</th>}
          <th>Status</th>{actions && <th></th>}
        </tr>
      </thead>
      <tbody>
        {sessions.map((s) => (
          <tr key={s.id}>
            <td>{fmtDate(s.session_date)}{s.is_trial ? <span className="tag">Trial</span> : null}</td>
            <td>{range(s.start_time, s.end_time)}</td>
            {showCustomer && <td>{s.customer_name}</td>}
            {showTrainer && <td>{s.trainer_name}</td>}
            <td><span className={'status ' + s.status}>{s.status}</span></td>
            {actions && <td className="actions">{actions(s)}</td>}
          </tr>
        ))}
      </tbody>
    </table>
    </div>
  );
}
