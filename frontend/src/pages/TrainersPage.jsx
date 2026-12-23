import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Layout from '../components/Layout';
import PageHead from '../components/PageHead';
import Modal from '../components/Modal';
import Avatar from '../components/Avatar';
import BookPt from '../components/BookPt';
import { api } from '../services/api';
import { getSession } from '../services/auth';
import { inr, fmtDate } from '../services/format';

function Details({ t }) {
  const rows = [
    ['Specialization', t.specialization], ['Experience', t.experience_years != null ? t.experience_years + ' years' : null],
    ['Personal Training charge', t.pt_charge != null ? inr(t.pt_charge) + ' per month' : null], ['With the gym since', fmtDate(t.joined_on)],
  ];
  return (
    <>
      <dl className="details">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className={v ? '' : 'unset'}>{v || 'Not set'}</dd></div>)}
        <div className="wide"><dt>About</dt><dd className={t.bio ? '' : 'unset'}>{t.bio || 'Not set'}</dd></div>
      </dl>
    </>
  );
}

// Customers: a grid of trainers (book, details). Staff manage trainers on the People page.
export default function TrainersPage() {
  const me = getSession();
  const isCustomer = me.role === 'customer';
  const [trainers, setTrainers] = useState([]);
  const [trial, setTrial] = useState(false);
  const [modal, setModal] = useState(null);   // { type: 'book' | 'details', trainer }
  const [notice, setNotice] = useState('');
  const [error, setError] = useState('');

  const loadTrial = () => api('/customer/trial').then((d) => setTrial(d.available)).catch(() => {});

  useEffect(() => {
    api('/trainers').then(setTrainers).catch((e) => setError(e.message));
    if (isCustomer) loadTrial();
  }, []);

  const done = (message) => { setModal(null); setNotice(message); loadTrial(); };

  return (
    <Layout>
      <PageHead title="Our trainers" sub="Pick a trainer, see their details, or book Personal Training for a month." />
      {error && <p className="error c-12">{error}</p>}
      {notice && <div className="banner c-12">{notice} <Link to="/customer">See my bookings</Link></div>}
      {trial && (
        <div className="banner trial c-12">
          <b>Free 2-day trial.</b> Choose any trainer, press Book, and tick the trial box. It is free and works once per member, for the same time on two days.
        </div>
      )}

      <div className="trainer-grid c-12">
        {trainers.map((t) => (
          <article className="panel trainer-card" key={t.id}>
            <div className="trainer-top">
              <Avatar user={{ ...t, role: 'trainer' }} size="lg" />
              <div>
                <h2>{t.full_name}</h2>
                <p className="muted">{t.specialization || 'Personal trainer'}</p>
              </div>
            </div>
            <div className="trainer-meta">
              <span><b>{t.experience_years != null ? t.experience_years : '-'}</b> years</span>
              <span><b>{t.pt_charge != null ? inr(t.pt_charge) : '-'}</b> per month</span>
            </div>
            {t.bio && <p className="bio">{t.bio}</p>}
            <div className="row">
              <button onClick={() => setModal({ type: 'book', trainer: t })}>Book this trainer</button>
              <button className="ghost" onClick={() => setModal({ type: 'details', trainer: t })}>Details</button>
            </div>
          </article>
        ))}
      </div>

      {modal && (
        <Modal onClose={() => setModal(null)}
          title={modal.type === 'book' ? 'Book Personal Training' : modal.trainer.full_name}>
          {modal.type === 'book' && <BookPt trainer={modal.trainer} trialAvailable={trial} onBooked={done} />}
          {modal.type === 'details' && <Details t={modal.trainer} />}
        </Modal>
      )}
    </Layout>
  );
}
