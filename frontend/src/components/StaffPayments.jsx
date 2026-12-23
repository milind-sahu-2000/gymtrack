import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { inr, dateOf, range, fmtDate } from '../services/format';
import PaymentHistory from './PaymentHistory';
import Payslip from './Payslip';

// Receptionist, trainer and cleaner: compensation, salary history with payslips. Trainers also see Personal Training money received.
export default function StaffPayments() {
  const [data, setData] = useState(null);
  const [slip, setSlip] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/payments/staff').then(setData).catch((e) => setError(e.message)); }, []);
  if (!data) return <p className="muted">{error || 'Loading...'}</p>;

  const { person, history, pt } = data;
  const lastPaid = history.find((h) => h.status === 'paid');
  const stats = [
    ['Monthly compensation', person.monthly_salary ? inr(person.monthly_salary) : 'Not set yet'],
    ['Last salary paid', lastPaid ? inr(lastPaid.amount) + ' on ' + dateOf(lastPaid.paid_at) : 'None yet'],
  ];
  if (pt) {
    stats.push(['Personal Training money received', inr(pt.received_total)]);
    stats.push(['Fees pending from customers', inr(pt.pending_total)]);
  }

  const openSlip = (r) => setSlip({
    name: person.full_name, role: person.role, period: r.period, amount: r.amount,
    paid_at: r.paid_at, method: r.method, reference: r.reference,
  });

  return (
    <>
      <div className="stats">
        {stats.map(([label, value]) => <div className="stat" key={label}><span>{label}</span><b>{value}</b></div>)}
      </div>

      <section className="panel c-12">
        <h2>Salary history and payslips</h2>
        <PaymentHistory rows={history} onPayslip={openSlip} empty="No salary has been paid yet." />
      </section>

      {pt && (
        <section className="panel c-12">
          <h2>Personal Training payments received</h2>
          {pt.items.length === 0 ? <p className="muted">No Personal Training payments received yet.</p> : (
            <table>
              <thead><tr><th>Paid on</th><th>Customer</th><th>Booking</th><th>Method</th><th>Reference</th><th className="num">Amount</th></tr></thead>
              <tbody>
                {pt.items.map((i) => (
                  <tr key={i.id}>
                    <td>{dateOf(i.paid_at)}</td><td>{i.customer_name}</td>
                    <td>{fmtDate(i.start_date)} to {fmtDate(i.end_date)}, {range(i.start_time, i.end_time)}</td>
                    <td>{i.method}</td><td className="mono">{i.reference}</td><td className="num">{inr(i.amount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      )}

      {slip && <Payslip slip={slip} onClose={() => setSlip(null)} />}
    </>
  );
}
