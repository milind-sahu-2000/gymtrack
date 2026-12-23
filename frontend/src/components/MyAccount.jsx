import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { getSession, saveSession } from '../services/auth';
import ProfileCard from './ProfileCard';
import ChangePassword from './ChangePassword';

// Own profile (edit on demand). Pay and payment history live on the Payments page.
export default function MyAccount() {
  const [me, setMe] = useState(null);
  const [error, setError] = useState('');

  const load = () => api('/me').then(setMe).catch((e) => setError(e.message));

  useEffect(() => {
    load();
  }, []);

  async function save(values) {
    await api('/me', { method: 'PUT', body: values });
    saveSession({ ...getSession(), name: values.full_name });
    await load();
  }

  async function savePhoto(photo) {
    await api('/me/photo', { method: 'PUT', body: { photo } });
    saveSession({ ...getSession(), photo });
    await load();
  }

  if (!me) return <p className="muted">{error || 'Loading...'}</p>;

  return (
    <>
      <section className="panel c-12">
        <ProfileCard profile={me} onSave={save} onPhoto={savePhoto} />
      </section>
      <ChangePassword />
    </>
  );
}
