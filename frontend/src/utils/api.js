// src/utils/api.js
// Shared fetch wrapper: adds `credentials: "include"` (sends JWT cookies)
// and attaches the CSRF header on state-changing requests.
//
// Backend contract (Flask-JWT-Extended):
//   - access_token_cookie        httpOnly, path=/api/
//   - refresh_token_cookie       httpOnly, path=/api/auth/refresh
//   - csrf_access_token          readable by JS  → send as X-CSRF-TOKEN
//   - csrf_refresh_token         readable by JS  → send as X-CSRF-TOKEN on /auth/refresh
// Errors come back as { "error": "..." } — we lift that into Error.message.

const SAFE_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

export function getCsrfCookie(name = "csrf_access_token") {
  const m = document.cookie.match(new RegExp(`(^| )${name}=([^;]+)`));
  return m ? decodeURIComponent(m[2]) : null;
}

export async function apiFetch(path, opts = {}) {
  const method = (opts.method || "GET").toUpperCase();
  const headers = { "Content-Type": "application/json", ...(opts.headers || {}) };

  if (!SAFE_METHODS.has(method)) {
    const csrf = getCsrfCookie();
    if (csrf) headers["X-CSRF-TOKEN"] = csrf;
  }

  const res = await fetch(path, {
    credentials: "include",
    ...opts,
    headers,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || `Request failed: ${res.status}`);
    err.status = res.status;
    throw err;
  }
  return data;
}