import { useEffect, useState } from 'react';
import { api } from '../services/api';
import { dateTime } from '../services/format';
import { TYPE_LABEL, STATUS_LABEL } from '../services/tickets';
import Modal from './Modal';

// One ticket as a conversation. Reply, and (for owner/receptionist) set the status; the person can reopen a resolved ticket.
export default function TicketThread({ id, onClose }) {
  const [data, setData] = useState(null);
  const [reply, setReply] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const load = () => api('/tickets/' + id).then(setData).catch((e) => setError(e.message));
  useEffect(() => { load(); }, [id]);

  async function run(call, after) {
    setError(''); setBusy(true);
    try {
      await call();
      if (after) after();
      await load();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  const sendReply = (e) => {
    e.preventDefault();
    run(() => api('/tickets/' + id + '/messages', { method: 'POST', body: { body: reply } }), () => setReply(''));
  };
  const setStatus = (status) => run(() => api('/tickets/' + id + '/status', { method: 'PATCH', body: { status } }));

  if (!data) {
    return <Modal title="Ticket" onClose={onClose} wide><p className={error ? 'error' : 'muted'}>{error || 'Loading...'}</p></Modal>;
  }
  const { ticket: t, messages } = data;
  const canReply = t.status !== 'resolved' && (t.is_mine || t.can_handle);

  return (
    <Modal title={t.subject} onClose={onClose} wide>
      <div className="ticket-meta">
        <span className={'status ' + t.status}>{STATUS_LABEL[t.status]}</span>
        <span className="muted">{TYPE_LABEL[t.type]}</span>
        {t.owner_only && <span className="tag">Owner only</span>}
        <span className="muted">Raised by {t.creator_name} ({t.creator_role}), {dateTime(t.created_at)}</span>
      </div>

      <ul className="thread">
        {messages.map((m) => (
          <li key={m.id} className={'msg ' + (m.author_id === t.created_by ? 'from-creator' : 'from-staff')}>
            <div className="msg-top"><b>{m.full_name || 'Removed user'}</b><span className="muted">{m.role}, {dateTime(m.created_at)}</span></div>
            <p>{m.body}</p>
          </li>
        ))}
      </ul>

      {error && <p className="error">{error}</p>}

      {canReply ? (
        <form onSubmit={sendReply}>
          <textarea required rows={3} maxLength={1000} placeholder="Write a reply" value={reply} onChange={(e) => setReply(e.target.value)} />
          <div className="row">
            <button disabled={busy}>Send reply</button>
            {t.can_handle && t.status === 'open' && <button type="button" className="ghost" onClick={() => setStatus('in_progress')}>Mark in progress</button>}
            {t.can_handle && <button type="button" className="ghost" onClick={() => setStatus('resolved')}>Resolve</button>}
          </div>
        </form>
      ) : (
        <div className="row">
          <p className="muted">This ticket is resolved.</p>
          {(t.is_mine || t.can_handle) && <button className="ghost" disabled={busy} onClick={() => setStatus('open')}>Reopen</button>}
        </div>
      )}
    </Modal>
  );
}
