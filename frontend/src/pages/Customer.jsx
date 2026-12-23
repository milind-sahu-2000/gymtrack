import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import MembershipPanel from '../components/MembershipPanel';
import MyAccount from '../components/MyAccount';
import TrainingManager from '../components/TrainingManager';
import { api } from '../services/api';
import { fmtDate, range } from '../services/format';

export default function Customer() {
  const [training, setTraining] = useState(null);   // null = still loading
  const [requests, setRequests] = useState([]);
  const [error, setError] = useState('');

  const load = () =>
    Promise.all([api('/customer/training'), api('/customer/requests')])
      .then(([t, r]) => { setTraining(t); setRequests(r); })
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  async function respond(request, approve) {
    setError('');
    try {
      await api('/customer/requests/' + request.id + '/respond', { method: 'POST', body: { approve } });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const hasTraining = training && (training.plans.length > 0 || training.sessions.length > 0);

  return (
    <Layout>
      <PageHead title="My training" sub="Your membership, your Personal Training and your profile." />
      {error && <p className="error c-12">{error}</p>}
      <MembershipPanel />

      {training && !hasTraining && (
        <section className="panel c-7 empty">
          <div className="plate" aria-hidden="true" />
          <h2>Book your first Personal Training</h2>
          <p className="muted">Personal Training is booked by the month: pick a trainer and a daily time slot. Try the free 2-day trial first if you haven't used it.</p>
          <Link className="btn" to="/trainers">Find a trainer</Link>
        </section>
      )}

      {requests.length > 0 && (
        <section className="panel c-12">
          <h2>Time change requests from your trainer</h2>
          <table>
            <thead><tr><th>Trainer</th><th>Now</th><th>Requested</th><th>Reason</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.trainer_name}</td>
                  <td>{fmtDate(r.session_date)}, {range(r.start_time, r.end_time)}</td>
                  <td>{fmtDate(r.new_date)}, {range(r.new_start_time, r.new_end_time)}</td>
                  <td>{r.message}</td>
                  <td><span className={'status ' + r.status}>{r.status}</span></td>
                  <td className="actions">
                    {r.status === 'pending' && (
                      <>
                        <button className="link" onClick={() => respond(r, true)}>Approve</button>
                        <button className="link danger" onClick={() => respond(r, false)}>Decline</button>
                      </>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      {hasTraining && (
        <TrainingManager data={training} onChange={load}
          cta={<Link className="btn small" to="/trainers">Book Personal Training</Link>} />
      )}

      <MyAccount />
    </Layout>
  );
}
