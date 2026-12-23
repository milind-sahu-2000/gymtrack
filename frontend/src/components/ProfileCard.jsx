import { useRef, useState } from 'react';
import { PROFILE_FIELDS } from '../services/profileFields';
import { inr, fmtDate } from '../services/format';
import Avatar from './Avatar';
import Modal from './Modal';
import PhotoCropper from './PhotoCropper';

function show(field, value) {
  if (value == null || value === '') return null;
  if (field.key === 'pt_charge' || field.key === 'monthly_salary') return inr(value);
  if (field.type === 'date') return fmtDate(value);
  return value + (field.unit || '');
}

// Read-only profile with an Edit button. The form (and Save) only appears while editing.
// managed = front desk / owner editing someone else, so they may also change the Personal Training charge.
export default function ProfileCard({ profile, onSave, onPhoto, managed = false, isOwner = false }) {
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [photoError, setPhotoError] = useState('');
  const [cropFile, setCropFile] = useState(null);   // the picture being cropped
  const fileRef = useRef(null);

  const fields = PROFILE_FIELDS.filter((f) => (!f.roles || f.roles.includes(profile.role)) && (!f.ownerOnly || isOwner));
  const editable = fields.filter((f) => managed || !f.managedOnly);

  function startEdit() {
    setForm(Object.fromEntries(editable.map((f) => [f.key, profile[f.key] ?? ''])));
    setError(''); setMsg(''); setEditing(true);
  }

  async function removePhoto() {
    setPhotoError('');
    try {
      await onPhoto(null);
    } catch (err) {
      setPhotoError(err.message);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      await onSave(form);
      setEditing(false);
      setMsg('Profile updated');
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <div className="person-head">
        <Avatar user={profile} size="xl" zoom />
        <div>
          <h2>{profile.full_name}</h2>
          <p className="muted">{profile.email}, joined {fmtDate(profile.joined_on)}</p>
          {onPhoto && (
            <div className="photo-actions">
              <button type="button" className="link" onClick={() => fileRef.current.click()}>
                {profile.photo ? 'Change photo' : 'Add photo'}
              </button>
              {profile.photo && <button type="button" className="link danger" onClick={removePhoto}>Remove</button>}
              <input ref={fileRef} type="file" accept="image/*" hidden
                onChange={(e) => { const f = e.target.files[0]; e.target.value = ''; if (f) setCropFile(f); }} />
            </div>
          )}
          {photoError && <p className="error">{photoError}</p>}
        </div>
        <b className="pill">{profile.role}</b>
      </div>

      {cropFile && (
        <Modal title="Adjust your photo" onClose={() => setCropFile(null)}>
          <PhotoCropper file={cropFile} onCancel={() => setCropFile(null)}
            onDone={async (data) => { await onPhoto(data); setCropFile(null); }} />
        </Modal>
      )}

      {!editing ? (
        <>
          <dl className="details">
            {fields.map((f) => {
              const v = show(f, profile[f.key]);
              return (
                <div key={f.key} className={f.type === 'textarea' ? 'wide' : ''}>
                  <dt>{f.label}</dt>
                  <dd className={v ? '' : 'unset'}>{v || 'Not set'}</dd>
                </div>
              );
            })}
          </dl>
          {msg && <p className="muted">{msg}</p>}
          <button onClick={startEdit}>Edit profile</button>
        </>
      ) : (
        <form onSubmit={submit}>
          <div className="form-grid">
            {editable.map((f) => (
              <label key={f.key} className={f.type === 'textarea' ? 'wide' : ''}>{f.label}{f.unit ? ` (${f.unit.trim()})` : ''}
                {f.type === 'textarea' ? (
                  <textarea rows={3} maxLength={300} value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                ) : (
                  <input type={f.type} required={f.required} step={f.type === 'number' ? 'any' : undefined}
                    min={f.type === 'number' ? 0 : undefined}
                    value={form[f.key]} onChange={(e) => setForm({ ...form, [f.key]: e.target.value })} />
                )}
              </label>
            ))}
          </div>
          {error && <p className="error">{error}</p>}
          <div className="row">
            <button disabled={busy}>{busy ? 'Saving...' : 'Save changes'}</button>
            <button type="button" className="link" onClick={() => setEditing(false)}>Cancel</button>
          </div>
        </form>
      )}
    </>
  );
}
