import { useState } from 'react';
import { CATEGORIES, stateOf } from '../services/inventory';

// Equipment list with a category filter. onRemove is only passed for owner and receptionist.
export default function InventoryTable({ items, onRemove, span }) {
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = items.filter((i) => (filter === 'All' || i.category === filter) && `${i.name} ${i.category}`.toLowerCase().includes(needle));

  return (
    <section className={'panel ' + span}>
      <div className="panel-head">
        <h2>Equipment</h2>
        <input type="search" className="search" placeholder="Search equipment" aria-label="Search equipment"
          value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="chips">
        {['All', ...CATEGORIES].map((c) => (
          <button key={c} className={'chip' + (filter === c ? ' on' : '')} onClick={() => setFilter(c)}>{c}</button>
        ))}
      </div>
      <table>
        <thead>
          <tr><th>Name</th><th>Type</th><th>Total</th><th>Available</th><th>Under maintenance</th><th>Status</th>{onRemove && <th></th>}</tr>
        </thead>
        <tbody>
          {shown.map((i) => {
            const [cls, label] = stateOf(i);
            return (
              <tr key={i.id}>
                <td><b>{i.name}</b></td><td>{i.category}</td><td>{i.quantity}</td><td>{i.available}</td><td>{i.in_maintenance}</td>
                <td><span className={'status ' + cls}>{label}</span></td>
                {onRemove && <td className="actions"><button className="link danger" onClick={() => onRemove(i)}>Remove</button></td>}
              </tr>
            );
          })}
        </tbody>
      </table>
      {shown.length === 0 && <p className="muted">No equipment matches.</p>}
    </section>
  );
}
