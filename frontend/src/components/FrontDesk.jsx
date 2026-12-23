import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { fmtDate, range } from '../services/format';
import Modal from './Modal';
import MoveSessionForm from './MoveSessionForm';
import PlanForm from './PlanForm';
import SessionList from './SessionList';

// Today's Personal Training schedule for all trainers (with Move and Cancel), and a form to book a month for a customer.
export default function FrontDesk() {
  const [todayList, setTodayList] = useState([]);
  const [trainers, setTrainers] = useState([]);
  const [customers, setCustomers] = useState([]);
  const [moving, setMoving] = useState(null);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const loadToday = () => api('/sessions/today').then(setTodayList).catch((e) => setError(e.message));
  useEffect(() => {
    loadToday();
    api('/trainers').then(setTrainers).catch((e) => setError(e.message));
    api('/people?role=customer').then(setCustomers).catch((e) => setError(e.message));
  }, []);

  async function cancel(s) {
    if (!window.confirm(`Cancel ${s.customer_name}'s session with ${s.trainer_name} on ${fmtDate(s.session_date)}, ${range(s.start_time, s.end_time)}?`)) return;
    setError(''); setMsg('');
    try {
      const data = await api('/sessions/' + s.id + '/cancel', { method: 'POST' });
      setMsg(data.message);
      loadToday();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <>
      <section className="panel c-7">
        <h2>Today's Personal Training</h2>
        {error && <p className="error">{error}</p>}
        <SessionList sessions={todayList} showTrainer showCustomer empty="No Personal Training sessions today."
          actions={(s) => s.status === 'scheduled' && s.upcoming && (
            <>
              <button className="link" onClick={() => setMoving(s)}>Move</button>
              <button className="link danger" onClick={() => cancel(s)}>Cancel</button>
            </>
          )} />
      </section>

      <section className="panel c-5">
        <h2>Book Personal Training</h2>
        <p className="muted">One booking covers a month at the same time slot.</p>
        {msg && <p className="ok-note">{msg}</p>}
        <PlanForm mode="staff" trainers={trainers} customers={customers} onBooked={(m) => { setMsg(m); loadToday(); }} />
      </section>

      {moving && (
        <Modal title="Move session" onClose={() => setMoving(null)}>
          <MoveSessionForm session={moving} onCancel={() => setMoving(null)}
            onDone={(m) => { setMoving(null); setMsg(m); loadToday(); }} />
        </Modal>
      )}
    </>
  );
}
