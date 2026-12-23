import { useState } from 'react';
import { dateOf } from '../services/format';
import { TYPE_LABEL, STATUS_LABEL } from '../services/tickets';

const FILTERS = [['all', 'All'], ['open', 'Open'], ['in_progress', 'In progress'], ['resolved', 'Resolved']];

// Tickets as a table with status filter and search. showCreator adds a column for who raised each one.
export default function TicketList({ title, tickets, onOpen, showCreator = false, empty = 'No tickets.' }) {
  const [filter, setFilter] = useState('all');
  const [q, setQ] = useState('');
  const needle = q.trim().toLowerCase();
  const shown = tickets.filter((t) =>
    (filter === 'all' || t.status === filter) && `${t.subject} ${t.creator_name} ${TYPE_LABEL[t.type]}`.toLowerCase().includes(needle));

  return (
    <section className="panel c-12">
      <div className="panel-head">
        <h2>{title}</h2>
        <input type="search" className="search" placeholder="Search tickets" aria-label="Search tickets" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <div className="chips">
        {FILTERS.map(([k, label]) => <button key={k} className={'chip' + (filter === k ? ' on' : '')} onClick={() => setFilter(k)}>{label}</button>)}
      </div>
      {shown.length === 0 ? <p className="muted">{tickets.length === 0 ? empty : 'No tickets match.'}</p> : (
        <table>
          <thead>
            <tr><th>Subject</th>{showCreator && <th>Raised by</th>}<th>Type</th><th>Status</th><th>Updated</th><th>Replies</th><th></th></tr>
          </thead>
          <tbody>
            {shown.map((t) => (
              <tr key={t.id}>
                <td><b>{t.subject}</b>{t.owner_only && <span className="tag">Owner only</span>}</td>
                {showCreator && <td>{t.creator_name}<br /><span className="muted">{t.creator_role}</span></td>}
                <td>{TYPE_LABEL[t.type]}</td>
                <td><span className={'status ' + t.status}>{STATUS_LABEL[t.status]}</span></td>
                <td>{dateOf(t.updated_at)}</td>
                <td>{Math.max(t.messages - 1, 0)}</td>
                <td className="actions"><button className="link" onClick={() => onOpen(t.id)}>Open</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </section>
  );
}
