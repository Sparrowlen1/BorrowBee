export const INTEREST_RATE = 0.15;
export const LOAN_TERM_DAYS = 30;
export const MIN_AMOUNT = 500;
export const NEW_USER_LIMIT = 5000;
// PASSCODE removed — the developer gate is now enforced server-side.

export const STATUS = {
  NONE:     "none",
  PENDING:  "pending",
  APPROVED: "approved",
  ACTIVE:   "active",
  REPAID:   "repaid",
  DECLINED: "declined",
};

export const K = (n) => `KES ${Number(n || 0).toLocaleString("en-US")}`;

export const total = (amt) => Math.round(amt * (1 + INTEREST_RATE));