import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import Avatar from '../components/Avatar';
import { api } from '../services/api';
import { fmtDate } from '../services/format';

// Weight goal in plain words, e.g. "5.5 kg to lose".
function goal(c) {
  if (c.weight_kg == null || c.target_weight_kg == null) return 'Goal not set';
  const diff = Math.round((c.weight_kg - c.target_weight_kg) * 10) / 10;
  if (diff === 0) return 'At target weight';
  return `${Math.abs(diff)} kg to ${diff > 0 ? 'lose' : 'gain'}`;
}

// Trainer: the customers who have booked with them. Read-only, and no contact, membership or payment details.
export default function ClientsPage() {
  const [clients, setClients] = useState([]);
  const [q, setQ] = useState('');
  const [error, setError] = useState('');

  useEffect(() => { api('/trainer/clients').then(setClients).catch((e) => setError(e.message)); }, []);
  const shown = clients.filter((c) => c.full_name.toLowerCase().includes(q.trim().toLowerCase()));
  const show = (v, unit) => (v != null ? v + unit : 'Not set');

  return (
    <Layout>
      <PageHead title="My clients" sub="Customers who have booked sessions with you." />
      {error && <p className="error c-12">{error}</p>}
      <div className="panel-head c-12">
        <span className="muted">{clients.length} client{clients.length === 1 ? '' : 's'}</span>
        <input type="search" className="search" placeholder="Search clients" aria-label="Search clients" value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      {clients.length === 0 && !error && <p className="muted c-12">No clients yet. Customers appear here after they book a session with you.</p>}

      <div className="trainer-grid c-12">
        {shown.map((c) => (
          <article className="panel trainer-card" key={c.id}>
            <div className="trainer-top">
              <Avatar user={{ ...c, role: 'customer' }} size="lg" />
              <div>
                <h2>{c.full_name}</h2>
                <p className="muted">{goal(c)}</p>
              </div>
            </div>
            <div className="trainer-meta">
              <span><b>{c.completed}</b> done</span>
              <span><b>{c.upcoming}</b> upcoming</span>
              <span><b>{c.total_sessions}</b> total</span>
            </div>
            <dl className="details">
              <div><dt>Height</dt><dd>{show(c.height_cm, ' cm')}</dd></div>
              <div><dt>Weight</dt><dd>{show(c.weight_kg, ' kg')}</dd></div>
              <div><dt>Target</dt><dd>{show(c.target_weight_kg, ' kg')}</dd></div>
              <div className="wide"><dt>Next session</dt>
                <dd>{c.next_session ? fmtDate(c.next_session.slice(0, 10)) + ', ' + c.next_session.slice(11, 16) : 'None booked'}</dd></div>
            </dl>
          </article>
        ))}
      </div>
    </Layout>
  );
}
