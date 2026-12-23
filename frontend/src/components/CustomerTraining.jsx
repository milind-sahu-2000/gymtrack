import { useEffect, useState } from 'react';
import { api } from '../services/api';
import Modal from './Modal';
import PlanForm from './PlanForm';
import TrainingManager from './TrainingManager';

// Front desk (on a customer's profile): see their Personal Training, book a month for them, cancel or move sessions.
export default function CustomerTraining({ customerId }) {
  const [data, setData] = useState(null);
  const [trainers, setTrainers] = useState([]);
  const [booking, setBooking] = useState(false);
  const [msg, setMsg] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/people/' + customerId + '/training').then(setData).catch((e) => setError(e.message));
  useEffect(() => {
    load();
    api('/trainers').then(setTrainers).catch((e) => setError(e.message));
  }, [customerId]);

  if (!data) return error ? <p className="error c-12">{error}</p> : null;

  return (
    <>
      {msg && <div className="banner c-12">{msg}</div>}
      <TrainingManager data={data} onChange={load}
        cta={<button className="btn small" onClick={() => { setMsg(''); setBooking(true); }}>Book Personal Training</button>} />
      {booking && (
        <Modal title="Book Personal Training" onClose={() => setBooking(false)}>
          <PlanForm mode="staff" trainers={trainers} customerId={customerId}
            onBooked={(m) => { setBooking(false); setMsg(m); load(); }} />
        </Modal>
      )}
    </>
  );
}
