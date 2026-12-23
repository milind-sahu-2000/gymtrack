import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { inr, dateTime } from '../services/format';
import Modal from './Modal';

// Printable receipt for one payment (a payment for several bookings has one line each). Loaded by its payment reference.
export default function Receipt({ reference, onClose }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => { api('/payments/receipt/' + encodeURIComponent(reference)).then(setData).catch((e) => setError(e.message)); }, [reference]);

  if (!data) return <Modal title="Receipt" onClose={onClose}><p className={error ? 'error' : 'muted'}>{error || 'Loading...'}</p></Modal>;

  return (
    <Modal title="Receipt" onClose={onClose}>
      <div className="payslip">
        <div className="payslip-head">
          <div className="gym-name">
            <b>{data.gym.name}</b>
            {data.gym.address && <span className="muted">{data.gym.address}</span>}
            {data.gym.phone && <span className="muted">{data.gym.phone}</span>}
          </div>
          <span>Receipt {data.receipt_no}</span>
        </div>
        <dl className="details">
          <div><dt>Received from</dt><dd>{data.customer.full_name}</dd></div>
          <div><dt>Date</dt><dd>{dateTime(data.paid_at)}</dd></div>
          <div><dt>Payment method</dt><dd>{data.method}</dd></div>
          {data.received_by && <div><dt>Cash received by</dt><dd>{data.received_by}</dd></div>}
          <div className="wide"><dt>Reference</dt><dd className="mono">{data.reference}</dd></div>
        </dl>
        <table>
          <thead><tr><th>Description</th><th className="num">Amount</th></tr></thead>
          <tbody>
            {data.lines.map((l, i) => <tr key={i}><td>{l.description}</td><td className="num">{inr(l.amount)}</td></tr>)}
            <tr className="total"><td>Total paid</td><td className="num">{inr(data.total)}</td></tr>
          </tbody>
        </table>
        <p className="muted">Thank you for your payment.</p>
      </div>
      <div className="row"><button onClick={() => window.print()}>Print or save as PDF</button></div>
    </Modal>
  );
}
