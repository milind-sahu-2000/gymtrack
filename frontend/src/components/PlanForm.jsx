import { useState } from 'react';
import { api } from '../services/api';
import { inr, today, plusHour, fmtDate, monthEnd, countSessions } from '../services/format';
import WeekdayPicker from './WeekdayPicker';

// Book Personal Training for one month: the same daily time slot on the chosen weekdays, starting on the chosen date.
// mode "customer": the trainer is fixed, and the free 2-day trial can be picked. mode "staff": book for a customer.
export default function PlanForm({ mode, trainer, trainers = [], customers = [], customerId, trialAvailable = false, onBooked }) {
  const [form, setForm] = useState({
    trainer_id: trainer ? trainer.id : '', customer_id: customerId || '', start_date: '', start_time: '', end_time: '',
    weekdays: [1, 2, 3, 4, 5, 6], trial: false,
  });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  const trial = mode === 'customer' && form.trial;
  const chosen = trainer || trainers.find((t) => String(t.id) === String(form.trainer_id));
  const sessions = countSessions(form.start_date, form.weekdays);
  const update = (field) => (e) => setForm({ ...form, [field]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setError(''); setBusy(true);
    try {
      const common = { start_time: form.start_time, end_time: form.end_time };
      const data = trial
        ? await api('/customer/sessions', { method: 'POST', body: { ...common, trainer_id: trainer.id, session_date: form.start_date, trial: true } })
        : await api(mode === 'customer' ? '/customer/plans' : '/plans', {
          method: 'POST',
          body: { ...common, trainer_id: Number(form.trainer_id), start_date: form.start_date, weekdays: form.weekdays,
            ...(mode === 'staff' ? { customer_id: Number(form.customer_id) } : {}) },
        });
      onBooked(data.message);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <form onSubmit={submit}>
      {trainer && (
        <p className="muted">
          {trainer.full_name}{trainer.pt_charge != null ? `, ${inr(trainer.pt_charge)} per month` : ''}
        </p>
      )}
      {mode === 'staff' && !trainer && (
        <label>Trainer
          <select required value={form.trainer_id} onChange={update('trainer_id')}>
            <option value="">Select...</option>
            {trainers.map((t) => <option key={t.id} value={t.id}>{t.full_name}{t.pt_charge != null ? `, ${inr(t.pt_charge)} per month` : ''}</option>)}
          </select>
        </label>
      )}
      {mode === 'staff' && !customerId && (
        <label>Customer
          <select required value={form.customer_id} onChange={update('customer_id')}>
            <option value="">Select...</option>
            {customers.map((c) => <option key={c.id} value={c.id}>{c.full_name}</option>)}
          </select>
        </label>
      )}

      {trialAvailable && mode === 'customer' && (
        <label className="check">
          <input type="checkbox" checked={form.trial} onChange={(e) => setForm({ ...form, trial: e.target.checked })} />
          <span>Use my free 2-day trial
            <small>Books this time slot on two days in a row instead of a month. One trial per member.</small>
          </span>
        </label>
      )}

      <div className="form-grid">
        <label>{trial ? 'First day' : 'Start date'}
          <input type="date" required min={today()} value={form.start_date} onChange={update('start_date')} />
        </label>
        <label>Start time
          <input type="time" required value={form.start_time}
            onChange={(e) => setForm({ ...form, start_time: e.target.value, end_time: plusHour(e.target.value) })} />
        </label>
        <label>End time
          <input type="time" required value={form.end_time} onChange={update('end_time')} />
        </label>
      </div>

      {!trial && (
        <>
          <div className="field">
            <span className="field-label">Days of the week</span>
            <WeekdayPicker value={form.weekdays} onChange={(weekdays) => setForm({ ...form, weekdays })} />
          </div>
          {form.start_date && (
            <p className="muted note">
              About {sessions} session{sessions === 1 ? '' : 's'} from {fmtDate(form.start_date)} to {fmtDate(monthEnd(form.start_date))}.
              {chosen && chosen.pt_charge != null ? ` Monthly fee ${inr(chosen.pt_charge)}.` : ''}
            </p>
          )}
        </>
      )}

      {error && <p className="error">{error}</p>}
      <button disabled={busy || (!trial && form.weekdays.length === 0)}>
        {busy ? 'Booking...' : trial ? 'Start free trial' : 'Book Personal Training'}
      </button>
    </form>
  );
}
