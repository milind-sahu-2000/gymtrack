import { getSession, clearSession } from './auth';

const BASE = import.meta.env.VITE_API_URL || (import.meta.env.DEV ? 'http://localhost:5000' : '');

// One place for all backend calls. Adds the JWT to every request.
export async function api(path, { method = 'GET', body } = {}) {
  if (!BASE) {
    throw Object.assign(
      new Error('The API is not configured for this deployment. Set the VITE_API_URL repository variable.'),
      { status: 503 }
    );
  }
  const session = getSession();
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(session ? { Authorization: 'Bearer ' + session.token } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    // Expired token anywhere in the app -> back to login
    if (res.status === 401 && path !== '/login') { clearSession(); window.location.hash = '#/login'; }
    throw Object.assign(new Error(data.error || 'Request failed'), { status: res.status });
  }
  return data;
}
