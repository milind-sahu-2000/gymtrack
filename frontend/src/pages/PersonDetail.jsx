import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import ProfileCard from '../components/ProfileCard';
import MembershipForm from '../components/MembershipForm';
import PayManager from '../components/PayManager';
import CustomerTraining from '../components/CustomerTraining';
import { api } from '../services/api';
import { getSession, homeFor } from '../services/auth';

// Owner and receptionist: open anyone's profile. Receptionist cannot open the owner and cannot see pay.
export default function PersonDetail() {
  const { id } = useParams();
  const navigate = useNavigate();
  const viewer = getSession();
  const [person, setPerson] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/people/' + id).then(setPerson).catch((e) => setError(e.message));
  useEffect(() => { setPerson(null); setError(''); load(); }, [id]);

  async function save(values) {
    await api('/people/' + id, { method: 'PUT', body: values });
    await load();
  }

  // back to the page you came from (dashboard or Trainers); falls back to the dashboard if there is no history
  function goBack() {
    if (window.history.state && window.history.state.idx > 0) navigate(-1);
    else navigate(homeFor(viewer.role));
  }

  async function restartTrial() {
    await api('/people/' + id + '/restart-trial', { method: 'POST' });
    await load();
  }

  // owner only: switch the account off or on (nothing is deleted)
  const [accountMsg, setAccountMsg] = useState('');
  async function setActive(active) {
    const ask = active ? `Reactivate ${person.full_name}? They will be able to log in again.`
      : `Deactivate ${person.full_name}? They will no longer be able to log in. Their records are kept.`;
    if (!window.confirm(ask)) return;
    setError(''); setAccountMsg('');
    try {
      const data = await api('/owner/users/' + id + (active ? '/reactivate' : '/deactivate'), { method: 'POST' });
      setAccountMsg(data.message);
      await load();
    } catch (err) {
      setError(err.message);
    }
  }

  async function savePhoto(photo) {
    await api('/people/' + id + '/photo', { method: 'PUT', body: { photo } });
    await load();
  }

  return (
    <Layout>
      <PageHead title="Manage profile" sub="Details, membership and pay for this person." />
      <div className="back c-12">
        <button className="chip" aria-label="Go back" title="Go back" onClick={goBack}>
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2"
            strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" style={{ display: 'block' }}>
            <path d="M19 12H5M11 6l-6 6 6 6" />
          </svg>
        </button>
      </div>
      {error && <p className="error c-12">{error}</p>}
      {person && !person.is_active && (
        <div className="banner off c-12">This account is deactivated. They cannot log in, and all their records are kept.</div>
      )}
      {person && (
        <>
          <section className={'panel ' + (person.role === 'customer' ? 'c-7' : 'c-12')}>
            <ProfileCard profile={person} onSave={save} onPhoto={savePhoto} managed isOwner={viewer.role === 'owner'} />
          </section>
          {person.role === 'customer' && (
            <MembershipForm key={person.id} userId={person.id} membership={person.membership} trialDaysLeft={person.trial_days_left}
              onSaved={load} onRestart={restartTrial} />
          )}
          {viewer.role === 'owner' && person.email !== viewer.email && (
            <section className="panel c-12">
              <div className="panel-head">
                <div>
                  <h2>Account</h2>
                  <p className="muted">{person.is_active ? 'Active. They can log in.' : 'Deactivated. They cannot log in.'}</p>
                  {accountMsg && <p className="ok-note">{accountMsg}</p>}
                </div>
                {person.is_active
                  ? <button className="ghost danger" onClick={() => setActive(false)}>Deactivate account</button>
                  : <button onClick={() => setActive(true)}>Reactivate account</button>}
              </div>
            </section>
          )}
          {person.role === 'customer' && <CustomerTraining customerId={person.id} />}
          {viewer.role === 'owner' && ['receptionist', 'trainer', 'cleaner'].includes(person.role) && (
            <PayManager userId={person.id} role={person.role} />
          )}
        </>
      )}
    </Layout>
  );
}
