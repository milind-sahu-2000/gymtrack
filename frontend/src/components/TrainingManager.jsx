import { useState } from 'react';
import { api } from '../services/api';
import { inr, fmtDate, range, dayNames } from '../services/format';
import Modal from './Modal';
import MoveSessionForm from './MoveSessionForm';
import SessionList from './SessionList';

// A customer's monthly Personal Training bookings and their sessions, with Cancel and Move.
// Used on the customer's own dashboard and by the front desk on a customer's profile.
export default function TrainingManager({ data, onChange, cta }) {
  const { plans, sessions } = data;
  const [view, setView] = useState('upcoming');
  const [moving, setMoving] = useState(null);
  const [note, setNote] = useState(null);

  async function run(call) {
    setNote(null);
    try {
      const res = await call();
      setNote({ msg: res.message });
      onChange();
    } catch (err) {
      setNote({ error: err.message });
    }
  }

  const cancelSession = (s) => {
    if (window.confirm(`Cancel the session on ${fmtDate(s.session_date)}, ${range(s.start_time, s.end_time)}?`))
      run(() => api('/sessions/' + s.id + '/cancel', { method: 'POST' }));
  };
  const cancelPlan = (p) => {
    const extra = p.paid ? ' The fee was already paid and is not refunded automatically.' : '';
    if (window.confirm(`Cancel the booking with ${p.trainer_name}? All of its upcoming sessions will be cancelled.${extra}`))
      run(() => api('/plans/' + p.id + '/cancel', { method: 'POST' }));
  };

  const isUpcoming = (s) => s.status === 'scheduled' && s.upcoming;
  const shown = view === 'upcoming' ? sessions.filter(isUpcoming) : sessions.filter((s) => !isUpcoming(s)).reverse();

  return (
    <>
      <section className="panel c-12">
        <div className="panel-head">
          <h2>Personal Training bookings</h2>
          {cta}
        </div>
        {note && (note.error ? <p className="error">{note.error}</p> : <p className="ok-note">{note.msg}</p>)}
        {plans.length === 0 ? <p className="muted">No monthly bookings yet.</p> : (
          <table>
            <thead><tr><th>Trainer</th><th>Time</th><th>Period</th><th>Days</th><th>Sessions left</th><th className="num">Monthly fee</th><th>Payment</th><th></th></tr></thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.id}>
                  <td><b>{p.trainer_name}</b></td>
                  <td>{range(p.start_time, p.end_time)}</td>
                  <td>{fmtDate(p.start_date)} to {fmtDate(p.end_date)}</td>
                  <td>{dayNames(p.weekdays)}</td>
                  <td>{p.status === 'active' ? `${p.upcoming_sessions} of ${p.total_sessions}` : '-'}</td>
                  <td className="num">{inr(p.fee)}</td>
                  <td>
                    {p.status === 'cancelled'
                      ? <span className="status cancelled">cancelled</span>
                      : <span className={'status ' + (p.paid ? 'paid' : 'pending')}>{p.paid ? 'paid' : 'to pay'}</span>}
                  </td>
                  <td className="actions">{p.status === 'active' && <button className="link danger" onClick={() => cancelPlan(p)}>Cancel booking</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel c-12">
        <div className="panel-head">
          <h2>Sessions</h2>
          <div className="chips">
            <button className={'chip' + (view === 'upcoming' ? ' on' : '')} onClick={() => setView('upcoming')}>Upcoming</button>
            <button className={'chip' + (view === 'past' ? ' on' : '')} onClick={() => setView('past')}>Past and cancelled</button>
          </div>
        </div>
        <SessionList sessions={shown} showTrainer empty={view === 'upcoming' ? 'No upcoming sessions.' : 'Nothing here yet.'}
          actions={(s) => isUpcoming(s) && (
            <>
              <button className="link" onClick={() => setMoving(s)}>Move</button>
              <button className="link danger" onClick={() => cancelSession(s)}>Cancel</button>
            </>
          )} />
      </section>

      {moving && (
        <Modal title="Move session" onClose={() => setMoving(null)}>
          <MoveSessionForm session={moving} onCancel={() => setMoving(null)}
            onDone={(message) => { setMoving(null); setNote({ msg: message }); onChange(); }} />
        </Modal>
      )}
    </>
  );
}
