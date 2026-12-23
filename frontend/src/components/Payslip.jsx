import Modal from './Modal';
import { inr, dateOf, fmtMonth } from '../services/format';

// Printable payslip. slip = { name, role, period, amount, paid_at, method, reference }
export default function Payslip({ slip, onClose }) {
  return (
    <Modal title="Payslip" onClose={onClose}>
      <div className="payslip">
        <div className="payslip-head">
          <b>GymTrack</b>
          <span>Payslip for {fmtMonth(slip.period)}</span>
        </div>
        <dl className="details">
          <div><dt>Employee</dt><dd>{slip.name}</dd></div>
          <div><dt>Role</dt><dd>{slip.role}</dd></div>
          <div><dt>Paid on</dt><dd>{dateOf(slip.paid_at) || 'Not paid yet'}</dd></div>
          <div><dt>Method</dt><dd>{slip.method || 'Not set'}</dd></div>
          <div className="wide"><dt>Reference</dt><dd className="mono">{slip.reference || 'Not set'}</dd></div>
        </dl>
        <table>
          <thead><tr><th>Earnings</th><th className="num">Amount</th></tr></thead>
          <tbody>
            <tr><td>Monthly salary</td><td className="num">{inr(slip.amount)}</td></tr>
            <tr><td>Deductions</td><td className="num">{inr(0)}</td></tr>
            <tr className="total"><td>Net pay</td><td className="num">{inr(slip.amount)}</td></tr>
          </tbody>
        </table>
      </div>
      <div className="row"><button onClick={() => window.print()}>Print or save as PDF</button></div>
    </Modal>
  );
}
