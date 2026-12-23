import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { fmtDate } from '../services/format';
import { CATEGORIES } from '../services/inventory';

const NEXT_LABEL = { requested: 'Mark ordered', ordered: 'Mark received' };

// A message that belongs to one card only, so "Order added" never shows up inside a different card.
function Notice({ note }) {
  if (!note) return null;
  if (note.error) return <p className="error">{note.error}</p>;
  return note.msg ? <p className="ok-note">{note.msg}</p> : null;
}

// Owner and receptionist: put equipment under maintenance, track fixes, order new equipment, add stock.
export default function InventoryAdmin({ items, onChange }) {
  const [tasks, setTasks] = useState([]);
  const [orders, setOrders] = useState([]);
  const [notes, setNotes] = useState({});   // one note per card: maint, tasks, orders, order, stock
  const [maint, setMaint] = useState({ equipment_id: '', units: 1, issue: '' });
  const [order, setOrder] = useState({ name: '', category: 'Machine', quantity: 1, note: '' });
  const [stock, setStock] = useState({ name: '', category: 'Machine', quantity: 1, notes: '' });

  const loadLists = () => {
    api('/maintenance').then(setTasks).catch((e) => setNotes((n) => ({ ...n, tasks: { error: e.message } })));
    api('/equipment-orders').then(setOrders).catch((e) => setNotes((n) => ({ ...n, orders: { error: e.message } })));
  };
  useEffect(() => { loadLists(); }, []);

  // run one action for one card: show its message in that card, then refresh the lists
  async function run(card, call, after) {
    setNotes((n) => ({ ...n, [card]: null }));
    try {
      const data = await call();
      setNotes((n) => ({ ...n, [card]: { msg: data.message } }));
      if (after) after();
      loadLists();
      onChange();
    } catch (err) {
      setNotes((n) => ({ ...n, [card]: { error: err.message } }));
    }
  }

  const send = (path, method, body) => () => api(path, { method, body });

  return (
    <>
      <section className="panel c-4">
        <h2>Put on maintenance</h2>
        <form onSubmit={(e) => { e.preventDefault(); run('maint', send('/maintenance', 'POST', { ...maint, units: Number(maint.units) }), () => setMaint({ equipment_id: '', units: 1, issue: '' })); }}>
          <label>Equipment
            <select required value={maint.equipment_id} onChange={(e) => setMaint({ ...maint, equipment_id: e.target.value })}>
              <option value="">Select...</option>
              {items.filter((i) => i.available > 0).map((i) => <option key={i.id} value={i.id}>{i.name} ({i.available} available)</option>)}
            </select>
          </label>
          <label>Units
            <input type="number" min="1" required value={maint.units} onChange={(e) => setMaint({ ...maint, units: e.target.value })} />
          </label>
          <label>Issue
            <input required maxLength={200} value={maint.issue} onChange={(e) => setMaint({ ...maint, issue: e.target.value })} />
          </label>
          <Notice note={notes.maint} />
          <button>Mark under maintenance</button>
        </form>
      </section>

      <section className="panel c-8">
        <h2>Maintenance tasks</h2>
        <Notice note={notes.tasks} />
        {tasks.length === 0 ? <p className="muted">No maintenance tasks.</p> : (
          <table>
            <thead><tr><th>Equipment</th><th>Units</th><th>Issue</th><th>Reported</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {tasks.map((t) => (
                <tr key={t.id}>
                  <td><b>{t.name}</b></td><td>{t.units}</td><td>{t.issue}</td><td>{fmtDate(t.created_at.slice(0, 10))}</td>
                  <td><span className={'status ' + t.status}>{t.status === 'open' ? 'in repair' : 'fixed'}</span></td>
                  <td className="actions">
                    {t.status === 'open' && <button className="link" onClick={() => run('tasks', send('/maintenance/' + t.id + '/done', 'PATCH'))}>Mark fixed</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      <section className="panel c-7">
        <h2>Equipment orders</h2>
        <Notice note={notes.orders} />
        {orders.length === 0 ? <p className="muted">No orders yet.</p> : (
          <table>
            <thead><tr><th>Item</th><th>Type</th><th>Qty</th><th>Note</th><th>Status</th><th></th></tr></thead>
            <tbody>
              {orders.map((o) => (
                <tr key={o.id}>
                  <td><b>{o.name}</b></td><td>{o.category}</td><td>{o.quantity}</td><td>{o.note}</td>
                  <td><span className={'status ' + o.status}>{o.status}</span></td>
                  <td className="actions">
                    {NEXT_LABEL[o.status] && <button className="link" onClick={() => run('orders', send('/equipment-orders/' + o.id + '/advance', 'PATCH'))}>{NEXT_LABEL[o.status]}</button>}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        <p className="muted tip">Marking an order received adds it to the equipment list automatically.</p>
      </section>

      <section className="panel c-5">
        <h2>Order new equipment</h2>
        <form onSubmit={(e) => { e.preventDefault(); run('order', send('/equipment-orders', 'POST', { ...order, quantity: Number(order.quantity) }), () => setOrder({ name: '', category: 'Machine', quantity: 1, note: '' })); }}>
          <label>Name
            <input required maxLength={100} value={order.name} onChange={(e) => setOrder({ ...order, name: e.target.value })} />
          </label>
          <div className="form-grid">
            <label>Type
              <select value={order.category} onChange={(e) => setOrder({ ...order, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Quantity
              <input type="number" min="1" required value={order.quantity} onChange={(e) => setOrder({ ...order, quantity: e.target.value })} />
            </label>
          </div>
          <label>Note
            <input maxLength={200} value={order.note} onChange={(e) => setOrder({ ...order, note: e.target.value })} />
          </label>
          <Notice note={notes.order} />
          <button>Add order</button>
        </form>
      </section>

      <section className="panel c-12">
        <h2>Add equipment to inventory</h2>
        <p className="muted">If the name is already in the list, the quantity is added to the existing one.</p>
        <form onSubmit={(e) => { e.preventDefault(); run('stock', send('/inventory', 'POST', { ...stock, quantity: Number(stock.quantity) }), () => setStock({ name: '', category: 'Machine', quantity: 1, notes: '' })); }}>
          <div className="form-grid four">
            <label>Name
              <input required maxLength={100} value={stock.name} onChange={(e) => setStock({ ...stock, name: e.target.value })} />
            </label>
            <label>Type
              <select value={stock.category} onChange={(e) => setStock({ ...stock, category: e.target.value })}>
                {CATEGORIES.map((c) => <option key={c}>{c}</option>)}
              </select>
            </label>
            <label>Quantity
              <input type="number" min="1" required value={stock.quantity} onChange={(e) => setStock({ ...stock, quantity: e.target.value })} />
            </label>
            <label>Notes
              <input maxLength={200} value={stock.notes} onChange={(e) => setStock({ ...stock, notes: e.target.value })} />
            </label>
          </div>
          <Notice note={notes.stock} />
          <div className="row"><button>Add to inventory</button></div>
        </form>
      </section>
    </>
  );
}
