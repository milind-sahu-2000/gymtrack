// A person's status as [status css class, label]: Deactivated for anyone switched off, otherwise a customer's membership or trial.
// Null for active staff.
export function accessOf(u) {
  if (!u.is_active) return ['cancelled', 'Deactivated'];
  if (u.role !== 'customer') return null;
  if (u.has_membership) return ['paid', 'Member'];
  if (u.trial_days_left > 0) return ['scheduled', `Trial, ${u.trial_days_left} day${u.trial_days_left === 1 ? '' : 's'} left`];
  return ['cancelled', 'Expired'];
}
