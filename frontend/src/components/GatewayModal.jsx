import { useState } from 'react';
import Modal from './Modal';
import { inr } from '../services/format';

const HINT = {
  UPI: 'Pay with any UPI app',
  Card: 'Debit or credit card',
  Netbanking: "Your bank's net banking",
  'Bank transfer': "Send from the gym's bank account",
};

// Cash wording for customers (pays at the desk, stays pending). The owner's payroll passes its own wording.
const CUSTOMER_CASH = {
  hint: 'Pay at the front desk. Stays pending until they confirm',
  note: 'Nothing is charged here. Pay the cash at the front desk, and the payment stays pending until they confirm it.',
  label: 'Request cash payment',
};

// Demo checkout window. onPay(method) must call the backend and return its response ({ reference, amount, message }).
// No card details are asked for or stored. A real gateway (Razorpay, Stripe) would open its own hosted checkout at this step.
export default function GatewayModal({ title, description, amount, methods, onPay, onClose, cash = CUSTOMER_CASH }) {
  const [method, setMethod] = useState(methods[0]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [done, setDone] = useState(null);

  async function pay() {
    setBusy(true); setError('');
    try {
      setDone(await onPay(method));
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  if (done) {
    return (
      <Modal title={done.pending ? 'Waiting for confirmation' : 'Payment successful'} onClose={onClose}>
        <div className="success">
          <div className={'tick' + (done.pending ? ' pending' : '')} aria-hidden="true">{done.pending ? '...' : '\u2713'}</div>
          <b>{inr(done.amount)}</b>
          <p className="muted">{done.message}</p>
          <p className="muted">{done.pending ? 'Your code' : 'Reference'} <span className="mono">{done.reference}</span></p>
          <button onClick={onClose}>Done</button>
        </div>
      </Modal>
    );
  }

  return (
    <Modal title={title} onClose={onClose}>
      <div className="pay-summary">
        <span className="muted">{description}</span>
        <b>{inr(amount)}</b>
      </div>
      <div className="methods" role="radiogroup" aria-label="Payment method">
        {methods.map((m) => (
          <button key={m} type="button" role="radio" aria-checked={method === m}
            className={'method' + (method === m ? ' on' : '')} onClick={() => setMethod(m)}>
            <b>{m}</b><span>{m === 'Cash' ? cash.hint : HINT[m]}</span>
          </button>
        ))}
      </div>
      {error && <p className="error">{error}</p>}
      <p className="muted note">{method === 'Cash' ? cash.note : 'Demo checkout: no real money is charged and no card details are collected.'}</p>
      <button onClick={pay} disabled={busy}>{busy ? 'Processing...' : method === 'Cash' ? cash.label : 'Pay ' + inr(amount)}</button>
    </Modal>
  );
}
