export const INTEREST_RATE = 0.15;
export const LOAN_TERM_DAYS = 30;
export const MIN_AMOUNT = 500;
export const NEW_USER_LIMIT = 5000;

// Statuses mirror the backend Loan.status values exactly (uppercase).
// ACTIVE is a legacy alias for DISBURSED — kept so older components keep working.
export const STATUS = {
  NONE:      "NONE",
  PENDING:   "PENDING",
  APPROVED:  "APPROVED",
  DISBURSED: "DISBURSED",
  ACTIVE:    "DISBURSED",   // legacy alias
  REPAID:    "REPAID",
  DECLINED:  "DECLINED",
};

export const K = (n) => `KES ${Number(n || 0).toLocaleString("en-US")}`;

export const total = (amt) => Math.round(amt * (1 + INTEREST_RATE));