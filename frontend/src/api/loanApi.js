// src/api/loanApi.js
import { apiFetch } from "../utils/api";

const BASE = "/api";

export const loanApi = {
  health: () => apiFetch(`${BASE}/health`),

  listLoans: () => apiFetch(`${BASE}/loans`),

  getLoan: (id) => apiFetch(`${BASE}/loans/${id}`),

  createLoan: (payload) =>
    apiFetch(`${BASE}/loans`, { method: "POST", body: JSON.stringify(payload) }),

  approve: (id, { amount } = {}) =>
    apiFetch(`${BASE}/loans/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({ amount: amount ?? null }),
    }),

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

  deleteLoan: (id) =>
    apiFetch(`${BASE}/loans/${id}`, { method: "DELETE" }),

  // NEW — borrower submits their M-Pesa number after approval.
  // Backend validates 10-digit format and sets payout_submitted_at.
  // Returns the updated loan dict.
  submitPayoutNumber: (id, phone) =>
    apiFetch(`${BASE}/loans/${id}/payout-number`, {
      method: "POST",
      body: JSON.stringify({ phone }),
    }),
};