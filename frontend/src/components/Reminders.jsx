import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { fmtDate } from '../services/format';

const KEY = 'dismissedReminders';
const readDismissed = () => { try { return JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch { return []; } };
const inDays = (d) => (d === 0 ? 'today' : d === 1 ? 'tomorrow' : `in ${d} days`);

const TEXT = {
  membership_soon: (i) => `Your ${i.plan} membership ends ${inDays(i.days)} (${fmtDate(i.date)}). Renew it to keep your access.`,
  membership_expired: (i) => `Your ${i.plan} membership ended on ${fmtDate(i.date)}. Renew it to keep training.`,
  trial: (i) => (i.days <= 1 ? 'Today is the last day of your free gym trial. Buy a membership to keep your account.'
    : `Your free gym trial has ${i.days} days left. Buy a membership to keep your account.`),
  plan_end: (i) => `Your Personal Training with ${i.trainer} ends ${inDays(i.days)} (${fmtDate(i.date)}). Book the next month if you want to continue.`,
};
const ACTION = {
  membership_soon: ['/payments', 'Renew'], membership_expired: ['/payments', 'Renew'],
  trial: ['/payments', 'Buy membership'], plan_end: ['/trainers', 'Book again'],
};

// Customer banners for anything about to end. Shown at the top of every page; each can be dismissed for this visit.
export default function Reminders() {
  const [items, setItems] = useState([]);
  const [hidden, setHidden] = useState(readDismissed);

  useEffect(() => { api('/customer/reminders').then(setItems).catch(() => {}); }, []);

  const keyOf = (i) => `${i.id}:${i.kind}:${i.days}`;
  const dismiss = (i) => {
    const next = [...hidden, keyOf(i)];
    setHidden(next);
    sessionStorage.setItem(KEY, JSON.stringify(next));
  };

  return items.filter((i) => !hidden.includes(keyOf(i))).map((i) => (
    <div className={'reminder ' + i.level} role="status" key={keyOf(i)}>
      <span>{TEXT[i.kind](i)}</span>
      <span className="reminder-actions">
        <Link className="btn small" to={ACTION[i.kind][0]}>{ACTION[i.kind][1]}</Link>
        <button className="icon" aria-label="Dismiss" onClick={() => dismiss(i)}>&times;</button>
      </span>
    </div>
  ));
}
