import { useState } from 'react';
import { NavLink, useNavigate } from 'react-router-dom';
import { getSession, clearSession } from '../services/auth';
import Icon from './Icon';
import Avatar from './Avatar';
import Modal from './Modal';
import Reminders from './Reminders';

const PAY = ['/payments', 'Payments', 'payments'];
const HELP = ['/support', 'Help & Support', 'help'];
const PEOPLE = ['/people', 'People', 'trainers'];
const STAFF_NAV = [PEOPLE, ['/inventory', 'Inventory', 'inventory'], PAY, HELP];
const NAV = {
  owner: [['/owner', 'Dashboard', 'dashboard'], ...STAFF_NAV],
  receptionist: [['/receptionist', 'Dashboard', 'dashboard'], ...STAFF_NAV],
  customer: [['/customer', 'Dashboard', 'dashboard'], ['/trainers', 'Trainers', 'trainers'], ['/inventory', 'Inventory', 'inventory'], PAY, HELP],
  trainer: [['/trainer', 'Dashboard', 'dashboard'], ['/clients', 'My clients', 'trainers'], PAY, HELP],
  cleaner: [['/cleaner', 'Dashboard', 'dashboard'], PAY, HELP],
};

// App frame: sidebar navigation (per role) + a content area that holds a grid of cards.
export default function Layout({ children }) {
  const navigate = useNavigate();
  const session = getSession();
  const [confirmOut, setConfirmOut] = useState(false);

  function logout() {
    clearSession();
    navigate('/login');
  }

  return (
    <div className="app">
      <aside className="side">
        <div className="brand">GymTrack</div>
        <nav>
          {(NAV[session.role] || []).map(([to, label, icon]) => (
            <NavLink key={to} to={to} end><Icon name={icon} />{label}</NavLink>
          ))}
        </nav>
        <div className="me">
          <Avatar user={session} size="sm" />
          <div className="who">
            <b>{session.name || session.email}</b>
            <span>{session.role}</span>
          </div>
          <button className="icon" onClick={() => setConfirmOut(true)} aria-label="Log out" title="Log out"><Icon name="logout" /></button>
        </div>
      </aside>
      <main className="page">
        {session.role === 'customer' && <Reminders />}
        {children}
      </main>

      {confirmOut && (
        <Modal title="Log out?" onClose={() => setConfirmOut(false)}>
          <p className="muted">Are you sure you want to log out of GymTrack?</p>
          <div className="row">
            <button onClick={logout}>Yes, log out</button>
            <button className="ghost" onClick={() => setConfirmOut(false)}>Stay logged in</button>
          </div>
        </Modal>
      )}
    </div>
  );
}
