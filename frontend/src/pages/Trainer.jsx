import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import MyAccount from '../components/MyAccount';
import LeaveApply from '../components/LeaveApply';
import RescheduleForm from '../components/RescheduleForm';
import SessionList from '../components/SessionList';
import { api } from '../services/api';
import { fmtDate, range } from '../services/format';

export default function Trainer() {
  const [summary, setSummary] = useState(null);
  const [today, setToday] = useState([]);
  const [upcoming, setUpcoming] = useState([]);
  const [requests, setRequests] = useState([]);
  const [selected, setSelected] = useState(null);   // session the trainer is asking to move
  const [error, setError] = useState('');

  const load = () =>
    Promise.all([api('/trainer/summary'), api('/trainer/today'), api('/trainer/upcoming'), api('/trainer/requests')])
      .then(([s, t, u, r]) => { setSummary(s); setToday(t); setUpcoming(u); setRequests(r); })
      .catch((e) => setError(e.message));

  useEffect(() => { load(); }, []);

  async function complete(session) {
    setError('');
    try {
      await api('/trainer/sessions/' + session.id + '/complete', { method: 'PATCH' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  const stats = summary && [
    ['Total sessions', summary.total],
    ['Completed', summary.completed],
    ['Today', summary.today],
    ['Upcoming', summary.upcoming],
    ['Charge per month', summary.pt_charge == null ? 'Not set' : '₹' + Number(summary.pt_charge).toLocaleString('en-IN')],
  ];

  return (
    <Layout>
      <PageHead title="Trainer dashboard" sub="Your sessions, time-change requests, pay and leave." />
      {error && <p className="error c-12">{error}</p>}
      {stats && (
        <div className="stats">
          {stats.map(([label, value]) => <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>)}
        </div>
      )}

      <section className="panel c-6">
        <h2>Today's schedule</h2>
        <SessionList sessions={today} showCustomer empty="No Personal Training sessions today."
          actions={(s) => s.status === 'scheduled' && <button className="link" onClick={() => complete(s)}>Mark done</button>} />
      </section>

      <section className="panel c-6">
        <h2>Upcoming sessions</h2>
        <SessionList sessions={upcoming} showCustomer empty="No upcoming sessions."
          actions={(s) => <button className="link" onClick={() => setSelected(s)}>Request change</button>} />
      </section>

      {selected && (
        <RescheduleForm session={selected} onCancel={() => setSelected(null)}
          onDone={() => { setSelected(null); load(); }} />
      )}

      {requests.length > 0 && (
        <section className="panel c-12">
          <h2>My change requests</h2>
          <table>
            <thead><tr><th>Customer</th><th>Now</th><th>Requested</th><th>Reason</th><th>Status</th></tr></thead>
            <tbody>
              {requests.map((r) => (
                <tr key={r.id}>
                  <td>{r.customer_name}</td>
                  <td>{fmtDate(r.session_date)}, {range(r.start_time, r.end_time)}</td>
                  <td>{fmtDate(r.new_date)}, {range(r.new_start_time, r.new_end_time)}</td>
                  <td>{r.message}</td>
                  <td><span className={'status ' + r.status}>{r.status === 'pending' ? 'waiting for customer' : r.status}</span></td>
                </tr>
              ))}
            </tbody>
          </table>
        </section>
      )}

      <MyAccount />
      <LeaveApply />
    </Layout>
  );
}
