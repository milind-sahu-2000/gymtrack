// Fields shown on a profile. roles = only for those roles. managedOnly = only front desk / owner can change it.
export const PROFILE_FIELDS = [
  { key: 'full_name', label: 'Full name', type: 'text', required: true },
  { key: 'phone', label: 'Phone', type: 'tel' },
  { key: 'date_of_birth', label: 'Date of birth', type: 'date' },
  { key: 'address', label: 'Address', type: 'text' },
  { key: 'emergency_contact', label: 'Emergency contact', type: 'text' },
  { key: 'height_cm', label: 'Height', type: 'number', unit: ' cm', roles: ['customer'] },
  { key: 'weight_kg', label: 'Weight', type: 'number', unit: ' kg', roles: ['customer'] },
  { key: 'target_weight_kg', label: 'Target weight', type: 'number', unit: ' kg', roles: ['customer'] },
  { key: 'specialization', label: 'Specialization', type: 'text', roles: ['trainer'] },
  { key: 'experience_years', label: 'Experience', type: 'number', unit: ' years', roles: ['trainer'] },
  { key: 'pt_charge', label: 'Personal Training charge per month', type: 'number', roles: ['trainer'], managedOnly: true },
  { key: 'bio', label: 'About', type: 'textarea', roles: ['trainer'] },
  { key: 'monthly_salary', label: 'Monthly salary', type: 'number', roles: ['receptionist', 'trainer', 'cleaner'], managedOnly: true, ownerOnly: true },
];
