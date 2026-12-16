// src/utils/api.js
//
// Shared fetch wrapper.
//
// AUTH MODES:
//   - If a developer token is present in sessionStorage → send as
//     `Authorization: Bearer <token>`. No CSRF needed.
//   - Otherwise → use httpOnly cookies (borrower mode). CSRF header
//     attached automatically on writes.
//
// sessionStorage is per-tab. A developer in tab 1 and borrower in tab 2
// never interfere. Closing the tab = developer logged out.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);
const DEV_TOKEN_KEY   = "borrowbee.developerToken";
const DEV_REFRESH_KEY = "borrowbee.developerRefresh";

export function getCsrfCookie(name = "csrf_access_token") {
  const m = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[2]) : null;
}

export function getDevToken() {
  try { return sessionStorage.getItem(DEV_TOKEN_KEY); } catch { return null; }
}

export function getDevRefreshToken() {
  try { return sessionStorage.getItem(DEV_REFRESH_KEY); } catch { return null; }
}

export function setDevTokens(access, refresh) {
  try {
    if (access)  sessionStorage.setItem(DEV_TOKEN_KEY, access);
    if (refresh) sessionStorage.setItem(DEV_REFRESH_KEY, refresh);
  } catch { /* sessionStorage unavailable */ }
}

export function clearDevTokens() {
  try {
    sessionStorage.removeItem(DEV_TOKEN_KEY);
    sessionStorage.removeItem(DEV_REFRESH_KEY);
  } catch { /* ignore */ }
}

function buildAuthHeaders(method, extra = {}) {
  const headers = { "Content-Type": "application/json", ...extra };

  const devToken = getDevToken();
  if (devToken && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${devToken}`;
  }

  const usingBearer = !!headers["Authorization"];
  if (!usingBearer && !SAFE_METHODS.has(method)) {
    const csrf = getCsrfCookie();
    if (csrf) headers["X-CSRF-TOKEN"] = csrf;
  }

  return headers;
}

export async function apiFetch(path, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const headers = buildAuthHeaders(method, opts.headers || {});

  const res = await fetch(path, { credentials: "include", ...opts, headers });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed: ${res.status}`);
    err.status = res.status;
    err.code   = data.code;
    throw err;
  }
  return data;
}

/**
 * Same auth handling as apiFetch, but returns the raw Response so callers
 * can `.blob()` it — used for PDF downloads (receipts, agreements).
 * Caller is responsible for `res.ok` check and error handling.
 */
export async function apiFetchBlob(path, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const headers = { ...(opts.headers || {}) };   // no JSON content-type on GETs

  const devToken = getDevToken();
  if (devToken && !headers["Authorization"]) {
    headers["Authorization"] = `Bearer ${devToken}`;
  }

  const usingBearer = !!headers["Authorization"];
  if (!usingBearer && !SAFE_METHODS.has(method)) {
    const csrf = getCsrfCookie();
    if (csrf) headers["X-CSRF-TOKEN"] = csrf;
  }

  return fetch(path, { credentials: "include", ...opts, headers });
}