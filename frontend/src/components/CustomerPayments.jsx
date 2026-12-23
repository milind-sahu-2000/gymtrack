import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { inr, fmtDate, range } from '../services/format';
import GatewayModal from './GatewayModal';
import PaymentHistory from './PaymentHistory';
import Receipt from './Receipt';

const METHODS = ['UPI', 'Card', 'Netbanking', 'Cash'];

// Customer: membership plans, Personal Training fees to pay, and payment history. Payments go through the gateway window.
export default function CustomerPayments() {
  const [data, setData] = useState(null);
  const [picked, setPicked] = useState([]);   // booking ids ticked for payment
  const [gateway, setGateway] = useState(null);
  const [receipt, setReceipt] = useState(null);   // payment reference whose receipt is open
  const [error, setError] = useState('');

  const load = () => api('/payments/customer')
    .then((d) => { setData(d); setPicked(d.plan_dues.map((p) => p.id)); })
    .catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  const m = data.membership;
  const dueAll = data.plan_dues.reduce((n, p) => n + Number(p.fee), 0);
  const dueSelected = data.plan_dues.filter((p) => picked.includes(p.id)).reduce((n, p) => n + Number(p.fee), 0);
  async function cancelCash(row) {
    setError('');
    try {
      await api('/payments/customer/cash/' + row.reference + '/cancel', { method: 'POST' });
      load();
    } catch (err) {
      setError(err.message);
    }
  }
  const toggle = (id) => setPicked(picked.includes(id) ? picked.filter((x) => x !== id) : [...picked, id]);

  const stats = [
    ['Membership', m ? (m.active ? 'Active till ' + fmtDate(m.end_date) : 'Expired') : data.trial_days_left > 0 ? 'Free trial' : 'None'],
    ['Personal Training fees to pay', inr(dueAll)],
    ['Total paid', inr(data.total_paid)],
  ];

  const payPlan = (p) => setGateway({
    title: 'Pay for membership', description: `${p.name} membership, ${p.months} month${p.months > 1 ? 's' : ''}`, amount: p.price, methods: METHODS,
    onPay: (method) => api('/payments/customer/membership', { method: 'POST', body: { plan_name: p.name, method } }),
  });
  const payPt = () => setGateway({
    title: 'Pay for Personal Training', description: `${picked.length} monthly booking${picked.length > 1 ? 's' : ''}`, amount: dueSelected, methods: METHODS,
    onPay: (method) => api('/payments/customer/pt', { method: 'POST', body: { plan_ids: picked, method } }),
  });

  return (
    <>
      {error && <p className="error c-12">{error}</p>}
      <div className="stats">
        {stats.map(([label, value]) => <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>)}
      </div>

      <section className="panel c-7">
        <h2>{m && m.active ? 'Extend your membership' : 'Choose a membership'}</h2>
        <p className="muted">{m && m.active ? 'The new period is added after your current end date.' : 'Your membership starts today.'}</p>
        <div className="plans">
          {data.plans.map((p) => (
            <div className="plan" key={p.name}>
              <b>{p.name}</b>
              <span className="muted">{p.months} month{p.months > 1 ? 's' : ''}</span>
              <strong>{inr(p.price)}</strong>
              <button onClick={() => payPlan(p)}>Pay {inr(p.price)}</button>
            </div>
          ))}
        </div>
      </section>

      <section className="panel c-5">
        <h2>Personal Training to pay</h2>
        {data.plan_dues.length === 0 ? <p className="muted">No Personal Training fees are due.</p> : (
          <>
            <table>
              <tbody>
                {data.plan_dues.map((s) => (
                  <tr key={s.id}>
                    <td><input type="checkbox" aria-label="Pay this booking" checked={picked.includes(s.id)} onChange={() => toggle(s.id)} /></td>
                    <td>{s.trainer_name}<br /><span className="muted">{fmtDate(s.start_date)} to {fmtDate(s.end_date)}, {range(s.start_time, s.end_time)}</span></td>
                    <td className="num">{inr(s.fee)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            <div className="row pay-row">
              <button onClick={payPt} disabled={picked.length === 0}>Pay {inr(dueSelected)}</button>
            </div>
          </>
        )}
      </section>

      <section className="panel c-12">
        <h2>Payment history</h2>
        <PaymentHistory rows={data.history} onCancel={cancelCash} onReceipt={(r) => setReceipt(r.reference)} />
      </section>

      {receipt && <Receipt reference={receipt} onClose={() => setReceipt(null)} />}
      {gateway && <GatewayModal {...gateway} onClose={() => { setGateway(null); load(); }} />}
    </>
  );
}
