import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../services/api';
import { getSession } from '../services/auth';
import { accessOf } from '../services/people';

// Dashboard counts. Each tile opens the matching tab on the People page.
export default function PeopleTiles() {
  const isOwner = getSession().role === 'owner';
  const [users, setUsers] = useState(null);
  useEffect(() => { api('/directory').then(setUsers).catch(() => {}); }, []);
  if (!users) return null;

  const live = users.filter((u) => u.is_active);   // deactivated people are not counted
  const count = (role) => live.filter((u) => u.role === role).length;
  const expired = live.filter((u) => accessOf(u) && accessOf(u)[1] === 'Expired').length;
  const tiles = [
    ['Customers', count('customer'), '/people?tab=customers'],
    ['Expired trials', expired, '/people?tab=customers&q=expired'],
    ['Trainers', count('trainer'), '/people?tab=trainers'],
    ['Cleaners', count('cleaner'), '/people?tab=cleaners'],
  ];
  if (isOwner) tiles.push(['Front desk', count('receptionist'), '/people?tab=frontdesk']);

  return (
    <div className="stats">
      {tiles.map(([label, value, to]) => (
        <Link className="stat" key={label} to={to}><span>{label}</span><b>{value}</b></Link>
      ))}
    </div>
  );
}
