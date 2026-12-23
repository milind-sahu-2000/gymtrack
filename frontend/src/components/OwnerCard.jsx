import { useEffect, useState } from 'react';
import { api } from '../services/api';
import Avatar from './Avatar';

// Who runs the gym, with only safe contact details (the server never sends address, birthday or emergency contact).
export default function OwnerCard() {
  const [owners, setOwners] = useState([]);
  useEffect(() => { api('/owner-card').then(setOwners).catch(() => {}); }, []);
  if (owners.length === 0) return null;

  return (
    <section className="panel c-4">
      <h2>Contact the owner</h2>
      <div className="owner-list">
        {owners.map((o) => (
          <div className="owner-card" key={o.email}>
            <Avatar user={{ ...o, role: 'owner' }} size="xl" zoom />
            <b>{o.full_name}</b>
            <span className="muted">Owner</span>
            <ul className="contact">
              <li><span>Email</span><a href={'mailto:' + o.email}>{o.email}</a></li>
              {o.phone && <li><span>Phone</span><a href={'tel:' + o.phone}>{o.phone}</a></li>}
            </ul>
          </div>
        ))}
      </div>
    </section>
  );
}
