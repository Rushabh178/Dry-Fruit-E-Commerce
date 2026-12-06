// One shared live connection (Server-Sent Events) for the whole app.
// The server only says "orders changed" / "products changed"…; pages then re-fetch
// through the normal API, so every user still only sees what they're allowed to.
import { getStoredAuthSession } from '../auth/authStorage.js';
import { ADMIN_TOKEN_KEY } from '../admin/adminSession.js';

const BASE = (import.meta.env.VITE_API_URL || 'http://localhost:5000/api/v1').replace(/\/$/, '');
const listeners = new Set();
let source = null;
let currentToken = '';

function pickToken() {
  const onStaffArea = /^\/(admin|delivery|secure-admin-login)/.test(window.location.pathname);
  const admin = localStorage.getItem(ADMIN_TOKEN_KEY) || '';
  const customer = getStoredAuthSession().token || '';
  return onStaffArea ? admin : customer || '';
}

function close() {
  if (source) source.close();
  source = null;
  currentToken = '';
}

/** Open (or re-open after a login/logout) the stream. Safe to call often. */
export function ensureConnected() {
  const token = pickToken();
  if (token === currentToken && source) return;
  close();
  if (!token) return;

  currentToken = token;
  source = new EventSource(`${BASE}/realtime/stream?token=${encodeURIComponent(token)}`);
  source.onmessage = (event) => {
    let payload;
    try {
      payload = JSON.parse(event.data);
    } catch (_error) {
      return;
    }
    if (!payload?.topic || payload.topic === 'connected') return;
    listeners.forEach((listener) => listener(payload));
  };
  // EventSource reconnects by itself; if the token was rejected, drop it so we retry on next ensureConnected().
  source.onerror = () => {
    if (source && source.readyState === EventSource.CLOSED) close();
  };
}

export function subscribe(listener) {
  listeners.add(listener);
  ensureConnected();
  return () => listeners.delete(listener);
}

// Re-evaluate the token whenever the session changes or the tab becomes active again.
window.addEventListener('storage', ensureConnected);
window.addEventListener('ng:auth-session-changed', ensureConnected);
document.addEventListener('visibilitychange', () => {
  if (document.visibilityState === 'visible') ensureConnected();
});
setInterval(() => listeners.size && ensureConnected(), 30000);
