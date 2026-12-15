// src/api/loanApi.js
//
// Real fetch to /api/* (Vite proxy -> :5000). Auth via httpOnly cookies.
// Errors are thrown as Error with .status set.

import { apiFetch } from "../utils/api";

const BASE = "/api";

export const loanApi = {
  health: () => apiFetch(`${BASE}/health`),

  listLoans: () => apiFetch(`${BASE}/loans`),

  getLoan: (id) => apiFetch(`${BASE}/loans/${id}`),

  createLoan: (payload) =>
    apiFetch(`${BASE}/loans`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  // { amount } overrides the approved amount. Backend rejects if null/<=0.
  approve: (id, { amount } = {}) =>
    apiFetch(`${BASE}/loans/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ amount: amount ?? null }),
    }),

  // { reason } is stored as a borrower-visible note.
  decline: (id, { reason } = {}) =>
    apiFetch(`${BASE}/loans/${id}/decline`, {
      method: "POST",
      body: JSON.stringify({ reason: reason ?? null }),
    }),

  disburse: (id, phone) =>
    apiFetch(`${BASE}/loans/${id}/disburse`, {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),

  repay: (id) =>
    apiFetch(`${BASE}/loans/${id}/repay`, { method: "POST" }),
};