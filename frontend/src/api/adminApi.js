// src/api/adminApi.js
// Shared helpers for every /admin/* page.
//
//   adminGet(path, fallback)   -> tries the backend. On 404 (endpoint not built yet)
//                                 or network/auth error, returns `fallback` so the
//                                 prototype keeps working with SAMPLE data. On a
//                                 working backend, unwraps {items:[...]} or returns
//                                 the body as-is.
//   adminPost(path, body, onErr) -> tries the backend. 404 is treated as success
//                                 (endpoint not built yet) — the UI updates
//                                 optimistically. Real 4xx/5xx call onErr(message)
//                                 if provided and return false.
//   refreshAdminCounts()        -> dispatches "bb:counts:refresh". AdminLayout listens
//                                 and refetches /api/admin/counts. Call this after
//                                 any mutation that changes a sidebar badge.

import { apiFetch } from "../utils/api";

export async function adminGet(path, fallback) {
  try {
    const r = await apiFetch(path);
    return r?.items ?? r;
  } catch (e) {
    if (e.status === 404) return fallback;      // endpoint not built → SAMPLE
    console.warn(`[adminGet] ${path}:`, e.message);
    return fallback;
  }
}

export async function adminPost(path, body, onError) {
  try {
    await apiFetch(path, {
      method: "POST",
      body: JSON.stringify(body || {}),
    });
    return true;
  } catch (e) {
    if (e.status === 404) return true;          // endpoint not built → pretend ok
    console.error(`[adminPost] ${path}:`, e.message);
    if (typeof onError === "function") onError(e.message || "Request failed");
    return false;
  }
}

export function refreshAdminCounts() {
  window.dispatchEvent(new CustomEvent("bb:counts:refresh"));
}