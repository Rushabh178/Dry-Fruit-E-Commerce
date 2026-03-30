export const CUSTOMER_TOKEN_KEY = 'ng_customer_access_token';
export const CUSTOMER_USER_KEY = 'ng_customer_user';
export const AUTH_SESSION_CHANGED_EVENT = 'ng:auth-session-changed';
const PERSISTENT_STORAGE = 'persistent';
const SESSION_STORAGE = 'session';

function readFromLocalStorage(key) {
  return localStorage.getItem(key) || '';
}

function readFromSessionStorage(key) {
  return sessionStorage.getItem(key) || '';
}

function readSessionFirst(key) {
  return readFromSessionStorage(key) || readFromLocalStorage(key);
}

function parseUser(raw) {
  try {
    return raw ? JSON.parse(raw) : null;
  } catch (_error) {
    return null;
  }
}

export function getStoredAuthSession() {
  const sessionToken = readFromSessionStorage(CUSTOMER_TOKEN_KEY);
  const localToken = readFromLocalStorage(CUSTOMER_TOKEN_KEY);
  const token = sessionToken || localToken;

  if (!token) {
    return { token: '', user: null, storage: null, rememberMe: false };
  }

  const sessionUser = parseUser(readFromSessionStorage(CUSTOMER_USER_KEY));
  const localUser = parseUser(readFromLocalStorage(CUSTOMER_USER_KEY));

  if (sessionToken) {
    return {
      token: sessionToken,
      user: sessionUser,
      storage: SESSION_STORAGE,
      rememberMe: false
    };
  }

  return {
    token: localToken,
    user: localUser,
    storage: PERSISTENT_STORAGE,
    rememberMe: true
  };
}

export function getStoredAuthToken() {
  return readSessionFirst(CUSTOMER_TOKEN_KEY);
}

export function getStoredAuthUser() {
  return parseUser(readSessionFirst(CUSTOMER_USER_KEY));
}

export function setStoredAuthSession({ token, user, rememberMe = true }) {
  const rawUser = JSON.stringify(user);

  if (rememberMe) {
    localStorage.setItem(CUSTOMER_TOKEN_KEY, token);
    localStorage.setItem(CUSTOMER_USER_KEY, rawUser);
    sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
    sessionStorage.removeItem(CUSTOMER_USER_KEY);
    window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT));
    return;
  }

  sessionStorage.setItem(CUSTOMER_TOKEN_KEY, token);
  sessionStorage.setItem(CUSTOMER_USER_KEY, rawUser);
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  localStorage.removeItem(CUSTOMER_USER_KEY);
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT));
}

export function clearStoredAuthSession() {
  localStorage.removeItem(CUSTOMER_TOKEN_KEY);
  localStorage.removeItem(CUSTOMER_USER_KEY);
  sessionStorage.removeItem(CUSTOMER_TOKEN_KEY);
  sessionStorage.removeItem(CUSTOMER_USER_KEY);
  window.dispatchEvent(new CustomEvent(AUTH_SESSION_CHANGED_EVENT));
}