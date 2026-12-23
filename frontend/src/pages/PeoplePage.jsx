import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import Avatar from '../components/Avatar';
import Modal from '../components/Modal';
import AddUserForm from '../components/AddUserForm';
import { api } from '../services/api';
import { getSession } from '../services/auth';
import { accessOf } from '../services/people';
import { inr } from '../services/format';

// One tab per kind of person. The owner also manages the front desk (receptionists).
const TABS = {
  customers: { label: 'Customers', role: 'customer', noun: 'customer' },
  trainers: { label: 'Trainers', role: 'trainer', noun: 'trainer' },
  cleaners: { label: 'Cleaners', role: 'cleaner', noun: 'cleaner' },
  frontdesk: { label: 'Front desk', role: 'receptionist', noun: 'front desk staff member', ownerOnly: true },
};

const nameCell = (u) => <><Avatar user={u} size="sm" /><b>{u.full_name}</b></>;
const accessCell = (u) => { const a = accessOf(u); return a ? <span className={'status ' + a[0]}>{a[1]}</span> : <span className="status paid">Active</span>; };
const COLUMNS = {
  customer: [['Name', nameCell], ['Email', (u) => u.email], ['Phone', (u) => u.phone || 'Not set'], ['Status', accessCell]],
  trainer: [['Name', nameCell], ['Email', (u) => u.email], ['Specialization', (u) => u.specialization || 'Not set'],
    ['Experience', (u) => (u.experience_years != null ? u.experience_years + ' yrs' : 'Not set')],
    ['Training charge / month', (u) => (u.pt_charge != null ? inr(u.pt_charge) : 'Not set')], ['Status', accessCell]],
  cleaner: [['Name', nameCell], ['Email', (u) => u.email], ['Phone', (u) => u.phone || 'Not set'], ['Status', accessCell]],
  receptionist: [['Name', nameCell], ['Email', (u) => u.email], ['Phone', (u) => u.phone || 'Not set'], ['Status', accessCell]],
};

// Owner and receptionist: everyone they manage, grouped into tabs. Receptionist cannot see the Front desk tab.
export default function PeoplePage() {
  const isOwner = getSession().role === 'owner';
  const [params, setParams] = useSearchParams();
  const asked = params.get('tab');
  const tabKey = TABS[asked] && (isOwner || !TABS[asked].ownerOnly) ? asked : 'customers';
  const tab = TABS[tabKey];

  const [users, setUsers] = useState([]);
  const [q, setQ] = useState(params.get('q') || '');
  const [adding, setAdding] = useState(false);
  const [showOff, setShowOff] = useState(false);   // include deactivated people
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const load = () => api('/directory').then(setUsers).catch((e) => setError(e.message));
  useEffect(() => { load(); }, []);

  const visibleTabs = Object.entries(TABS).filter(([, t]) => !t.ownerOnly || isOwner);
  const offInTab = users.filter((u) => u.role === tab.role && !u.is_active).length;
  const inTab = users.filter((u) => u.role === tab.role && (showOff || u.is_active));
  const needle = q.trim().toLowerCase();
  const shown = inTab.filter((u) =>
    `${u.full_name} ${u.email} ${u.phone || ''} ${u.specialization || ''} ${accessOf(u) ? accessOf(u)[1] : ''}`.toLowerCase().includes(needle));

  const switchTab = (key) => { setParams({ tab: key }); setQ(''); setNotice(''); setError(''); };

  async function restart(user) {
    setError(''); setNotice('');
    try {
      const data = await api('/people/' + user.id + '/restart-trial', { method: 'POST' });
      setNotice(data.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function setActive(user, active) {
    const ask = active ? `Reactivate ${user.full_name}? They will be able to log in again.`
      : `Deactivate ${user.full_name}? They will no longer be able to log in. Their records are kept.`;
    if (!window.confirm(ask)) return;
    setError(''); setNotice('');
    try {
      const data = await api('/owner/users/' + user.id + (active ? '/reactivate' : '/deactivate'), { method: 'POST' });
      setNotice(data.message);
      load();
    } catch (err) {
      setError(err.message);
    }
  }

  return (
    <Layout>
      <PageHead title="People" sub={isOwner ? 'Customers, trainers, cleaners and front desk staff.' : 'Customers, trainers and cleaners.'} />
      {error && <p className="error c-12">{error}</p>}
      {notice && <div className="banner c-12">{notice}</div>}

      <section className="panel c-12">
        <div className="tabs" role="tablist">
          {visibleTabs.map(([key, t]) => (
            <button key={key} role="tab" aria-selected={tabKey === key} className={'tab' + (tabKey === key ? ' on' : '')} onClick={() => switchTab(key)}>
              {t.label}<span className="count">{users.filter((u) => u.role === t.role && u.is_active).length}</span>
            </button>
          ))}
        </div>

        <div className="panel-head">
          <input type="search" className="search" placeholder={`Search ${tab.label.toLowerCase()}`} aria-label={`Search ${tab.label}`}
            value={q} onChange={(e) => setQ(e.target.value)} />
          {offInTab > 0 && (
            <label className="inline check-inline">
              <input type="checkbox" checked={showOff} onChange={(e) => setShowOff(e.target.checked)} /> Show deactivated ({offInTab})
            </label>
          )}
          <button onClick={() => setAdding(true)}>Add {tab.noun}</button>
        </div>

        {shown.length === 0 ? <p className="muted">{inTab.length === 0 ? `No ${tab.label.toLowerCase()} yet.` : `No one matches "${q}".`}</p> : (
          <table>
            <thead><tr>{COLUMNS[tab.role].map(([head]) => <th key={head}>{head}</th>)}<th></th></tr></thead>
            <tbody>
              {shown.map((u) => (
                <tr key={u.id} className={u.is_active ? '' : 'row-off'}>
                  {COLUMNS[tab.role].map(([head, cell]) => <td key={head}>{cell(u)}</td>)}
                  <td className="actions">
                    <Link to={'/person/' + u.id}>View profile</Link>
                    {u.is_active && accessOf(u) && accessOf(u)[1] === 'Expired' && <button className="link" onClick={() => restart(u)}>Restart 3-day trial</button>}
                    {isOwner && (u.is_active
                      ? <button className="link danger" onClick={() => setActive(u, false)}>Deactivate</button>
                      : <button className="link" onClick={() => setActive(u, true)}>Reactivate</button>)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </section>

      {adding && (
        <Modal title={'Add ' + tab.noun} onClose={() => setAdding(false)}>
          <AddUserForm roles={[tab.role]} onAdded={() => { setAdding(false); setNotice('Added. They can log in with the email and password you set.'); load(); }} />
        </Modal>
      )}
    </Layout>
  );
}
