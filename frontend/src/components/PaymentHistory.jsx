import { inr, dateOf } from '../services/format';

// Payment rows as a table. Pass onPayslip to get a Payslip button on paid salary rows.
export default function PaymentHistory({ rows, onPayslip, onCancel, onReceipt, empty = 'No payments yet.' }) {
  if (!rows.length) return <p className="muted">{empty}</p>;
  return (
    <table>
      <thead>
        <tr><th>Date</th><th>Description</th><th>Method</th><th>Reference</th><th className="num">Amount</th><th>Status</th>{(onPayslip || onCancel || onReceipt) && <th></th>}</tr>
      </thead>
      <tbody>
        {rows.map((r) => (
          <tr key={r.id}>
            <td>{dateOf(r.paid_at || r.created_at)}</td>
            <td>{r.description}</td>
            <td>{r.method || '-'}</td>
            <td className="mono">{r.reference || '-'}</td>
            <td className="num">{inr(r.amount)}</td>
            <td><span className={'status ' + r.status}>{r.status}</span></td>
            {(onPayslip || onCancel || onReceipt) && (
              <td className="actions">
                {onReceipt && r.status === 'paid' && r.reference && ['membership', 'pt'].includes(r.kind) && <button className="link" onClick={() => onReceipt(r)}>Receipt</button>}
                {onPayslip && r.kind === 'salary' && r.status === 'paid' && <button className="link" onClick={() => onPayslip(r)}>Payslip</button>}
                {onCancel && r.method === 'Cash' && r.status === 'pending' && <button className="link danger" onClick={() => onCancel(r)}>Cancel request</button>}
              </td>
            )}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
