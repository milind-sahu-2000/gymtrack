// Keeps the logged-in user's session (token, role, email, name) in the browser.
const KEY = 'session';

export const getSession = () => JSON.parse(localStorage.getItem(KEY) || 'null');
export const saveSession = (session) => localStorage.setItem(KEY, JSON.stringify(session));
export const clearSession = () => localStorage.removeItem(KEY);

// Each role has its own dashboard at /<role>  (owner, receptionist, trainer, customer, cleaner)
export const homeFor = (role) => '/' + role;
