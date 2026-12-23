import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { inr, dateOf, fmtDate, fmtMonth, today } from '../services/format';
import GatewayModal from './GatewayModal';
import CashApprovals from './CashApprovals';
import Payslip from './Payslip';
import Receipt from './Receipt';

const SALARY_METHODS = ['Bank transfer', 'UPI', 'Cash'];
const SALARY_CASH = { hint: 'Handed over in cash. Recorded as paid', note: 'The salary is recorded as paid in cash right away.', label: 'Record cash payment' };
const KINDS = [['all', 'All'], ['membership', 'Membership'], ['pt', 'Personal Training'], ['salary', 'Salary']];
const KIND_LABEL = { membership: 'Membership', pt: 'Personal Training', salary: 'Salary' };

// Owner: whether every customer has paid, a salary payroll paid through the gateway window, and all transactions.
export default function OwnerPayments() {
  const [overview, setOverview] = useState(null);
  const [period, setPeriod] = useState(today().slice(0, 7));
  const [payroll, setPayroll] = useState([]);
  const [gateway, setGateway] = useState(null);
  const [slip, setSlip] = useState(null);
  const [receipt, setReceipt] = useState(null);
  const [q, setQ] = useState('');
  const [kind, setKind] = useState('all');
  const [error, setError] = useState('');

  const loadOverview = () => api('/payments/owner/overview').then(setOverview).catch((e) => setError(e.message));
  const loadPayroll = () => api('/payments/owner/payroll?period=' + period).then(setPayroll).catch((e) => setError(e.message));
  useEffect(() => { loadOverview(); }, []);
  useEffect(() => { if (period) loadPayroll(); }, [period]);

  if (!overview) return <p className="muted">{error || 'Loading...'}</p>;

  const { stats, customers, transactions } = overview;
  const needle = q.trim().toLowerCase();
  const shownCustomers = customers.filter((c) => c.full_name.toLowerCase().includes(needle));
  const shownTx = transactions.filter((t) => kind === 'all' || t.kind === kind);

  const paySalary = (r) => {
    const amount = r.amount != null ? Number(r.amount) : Number(r.monthly_salary);
    setGateway({
      title: 'Pay salary', description: `${r.full_name}, ${fmtMonth(period)}`, amount, methods: SALARY_METHODS, cash: SALARY_CASH,
      onPay: (method) => api('/payments/owner/salary', { method: 'POST', body: { user_id: r.id, period, method } }),
    });
  };

  return (
    <>
      {error && <p className="error c-12">{error}</p>}
      <div className="stats">
        <div className="stat"><span>Received this month</span><b>{inr(stats.received_this_month)}</b></div>
        <div className="stat"><span>Personal Training fees not yet paid</span><b>{inr(stats.pt_due)}</b></div>
        <div className="stat"><span>Salaries paid this month</span><b>{inr(stats.salaries_this_month)}</b></div>
      </div>

      <CashApprovals onChange={loadOverview} />

      <section className="panel c-12">
        <div className="panel-head">
          <h2>Customer payments</h2>
          <input type="search" className="search" placeholder="Search customers" aria-label="Search customers" value={q} onChange={(e) => setQ(e.target.value)} />
        </div>
        <table>
          <thead><tr><th>Customer</th><th>Membership</th><th>Personal Training fees</th><th>Last payment</th></tr></thead>
          <tbody>
            {shownCustomers.map((c) => (
              <tr key={c.id}>
                <td><b>{c.full_name}</b></td>
                <td>
                  {c.plan_name
                    ? <span className={'status ' + (c.active ? 'paid' : 'cancelled')}>{c.active ? `Paid, ${c.plan_name} till ${fmtDate(c.end_date)}` : `Expired on ${fmtDate(c.end_date)}`}</span>
                    : <span className="status cancelled">Not paid</span>}
                </td>
                <td>
                  {c.pt_due > 0
                    ? <span className="status pending">{inr(c.pt_due)} due ({c.pt_due_count} session{c.pt_due_count > 1 ? 's' : ''})</span>
                    : <span className="status paid">Nothing due</span>}
                </td>
                <td>{c.last_paid ? dateOf(c.last_paid) : 'Never'}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {shownCustomers.length === 0 && <p className="muted">No customers match.</p>}
      </section>

      <section className="panel c-12">
        <div className="panel-head">
          <h2>Staff payroll</h2>
          <label className="inline">Month
            <input type="month" value={period} onChange={(e) => setPeriod(e.target.value)} />
          </label>
        </div>
        <table>
          <thead><tr><th>Staff</th><th className="num">Salary</th><th>Status</th><th>Paid on</th><th>Reference</th><th></th></tr></thead>
          <tbody>
            {payroll.map((r) => {
              const amount = r.amount != null ? Number(r.amount) : Number(r.monthly_salary || 0);
              const paid = r.status === 'paid';
              return (
                <tr key={r.id}>
                  <td><b>{r.full_name}</b><br /><span className="muted">{r.role}</span></td>
                  <td className="num">{amount > 0 ? inr(amount) : 'Not set'}</td>
                  <td><span className={'status ' + (paid ? 'paid' : 'pending')}>{paid ? 'paid' : 'to pay'}</span></td>
                  <td>{paid ? dateOf(r.paid_at) : '-'}</td>
                  <td className="mono">{r.reference || '-'}</td>
                  <td className="actions">
                    {paid && <button className="link" onClick={() => setSlip({ name: r.full_name, role: r.role, period, amount, paid_at: r.paid_at, method: r.method, reference: r.reference })}>Payslip</button>}
                    {!paid && amount > 0 && <button className="btn small" onClick={() => paySalary(r)}>Pay salary</button>}
                    {!paid && !(amount > 0) && <Link to={'/person/' + r.id}>Set salary</Link>}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </section>

      <section className="panel c-12">
        <div className="panel-head">
          <h2>All transactions</h2>
          <div className="chips">
            {KINDS.map(([k, label]) => <button key={k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => setKind(k)}>{label}</button>)}
          </div>
        </div>
        {shownTx.length === 0 ? <p className="muted">No transactions.</p> : (
          <table>
            <thead><tr><th>Date</th><th>Person</th><th>Type</th><th>Description</th><th>Method</th><th>Reference</th><th className="num">Amount</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {shownTx.map((t) => (
                <tr key={t.id}>
                  <td>{dateOf(t.paid_at || t.created_at)}</td><td>{t.full_name}</td><td>{KIND_LABEL[t.kind]}</td><td>{t.description}</td>
                  <td>{t.method || '-'}</td><td className="mono">{t.reference || '-'}</td><td className="num">{inr(t.amount)}</td>
                  <td><span className={'status ' + t.status}>{t.status}</span></td>
                  <td className="actions">
                    {t.status === 'paid' && t.reference && ['membership', 'pt'].includes(t.kind) && <button className="link" onClick={() => setReceipt(t.reference)}>Receipt</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {receipt && <Receipt reference={receipt} onClose={() => setReceipt(null)} />}
      {gateway && <GatewayModal {...gateway} onClose={() => { setGateway(null); loadPayroll(); loadOverview(); }} />}
      {slip && <Payslip slip={slip} onClose={() => setSlip(null)} />}
    </>
  );
}
