import { useEffect, useState } from 'react';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import OwnerCard from '../components/OwnerCard';
import NewTicketForm from '../components/NewTicketForm';
import TicketList from '../components/TicketList';
import TicketThread from '../components/TicketThread';
import { api } from '../services/api';
import { getSession } from '../services/auth';

const SUB = {
  owner: 'Every ticket from members and staff. Reply, set the status and resolve.',
  receptionist: 'Answer members and staff, and raise a ticket of your own if you need the owner.',
  default: 'Raise a ticket for anything that needs attention. Replies appear here.',
};

// Everyone except the owner can raise tickets. Owner and receptionist answer and resolve them.
export default function SupportPage() {
  const role = getSession().role;
  const [tickets, setTickets] = useState([]);
  const [openId, setOpenId] = useState(null);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/tickets').then(setTickets).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const canRaise = role !== 'owner';
  const handles = role === 'owner' || role === 'receptionist';
  const mine = tickets.filter((t) => t.is_mine);
  const toHandle = tickets.filter((t) => !t.is_mine);

  return (
    <Layout>
      <PageHead title="Help & Support" sub={SUB[role] || SUB.default} />
      {error && <p className="error c-12">{error}</p>}
      {notice && <div className="banner c-12">{notice}</div>}

      {canRaise && <OwnerCard />}
      {canRaise && (
        <section className="panel c-8">
          <h2>Raise a ticket</h2>
          <NewTicketForm onCreated={(m) => { setNotice(m); load(); }} />
        </section>
      )}

      {handles && (
        <TicketList title={role === 'owner' ? 'All tickets' : 'Tickets to answer'} tickets={toHandle} showCreator onOpen={setOpenId}
          empty="No tickets from members or staff yet." />
      )}
      {canRaise && <TicketList title="My tickets" tickets={mine} onOpen={setOpenId} empty="You have not raised any tickets yet." />}

      {openId && <TicketThread id={openId} onClose={() => { setOpenId(null); load(); }} />}
    </Layout>
  );
}
