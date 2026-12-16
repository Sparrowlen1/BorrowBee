import { useEffect, useState } from "react";
import { X, Check } from "lucide-react";
import { NEW_USER_LIMIT, INTEREST_RATE } from "../utils/constants";

const LIMIT = NEW_USER_LIMIT ?? 5000;
const fmtKES = (n) => `KES ${Number(n || 0).toLocaleString("en-KE")}`;

export default function ApproveDialog({ loan, open, onClose, onConfirm }) {
  const requested = Number(loan?.amount) || 0;
  const borrowerLimit = loan?.borrowerLimit ?? LIMIT;
  const isAboveLimit  = requested > borrowerLimit;
  const isNewUser     = loan?.borrowerLevel === "New";

  const [override,   setOverride]   = useState(false);
  const [amount,     setAmount]     = useState(requested);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (open) {
      setOverride(false);
      setAmount(requested);
    }
  }, [loan?.id, requested, open]);

  if (!open) return null;

  const handleConfirm = async () => {
    setSubmitting(true);
    try {
      await onConfirm({ amount: override ? Number(amount) : requested });
    } finally {
      setSubmitting(false);
    }
  };

  const invalidOverride =
    override && (!amount || Number(amount) < 1000 || Number(amount) > 100000);

  const previewAmount   = override ? Number(amount) || 0 : requested;
  const previewInterest = Math.round(previewAmount * INTEREST_RATE);
  const previewTotal    = previewAmount + previewInterest;
  const willBumpLimit   = previewAmount > borrowerLimit;

  return (
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 z-50 grid place-items-center bg-black/65 p-4"
      onClick={(e) => e.target === e.currentTarget && !submitting && onClose()}
    >
      <div className="bg-[#0B2A25] text-[#F0FDF4] border border-white/10 rounded-2xl p-6 w-full max-w-[500px] flex flex-col gap-4">
        <div className="flex justify-between items-start gap-3">
          <div>
            <h2 className="text-xl font-extrabold m-0">Approve loan</h2>
            <p className="text-[#A9C4BE] text-[13px] mt-1 m-0">
              {loan?.borrowerName} · Requested {fmtKES(requested)}
            </p>
          </div>
          <button
            onClick={onClose}
            disabled={submitting}
            className="bg-transparent border-0 text-[#A9C4BE] p-1 hover:text-white disabled:opacity-50"
            aria-label="Close"
          >
            <X size={20} />
          </button>
        </div>

        {isAboveLimit ? (
          <div className="bg-[#FFB300]/10 border border-[#FFB300]/40 rounded-xl px-3.5 py-2.5 text-[13px]">
            <p className="m-0 font-bold text-[#FFB300]">Above limit</p>
            <p className="m-0 mt-1 text-[#F0FDF4]/80">
              This borrower&apos;s limit is {fmtKES(borrowerLimit)}. Approving this
              request will raise their limit to the approved amount.
            </p>
          </div>
        ) : isNewUser ? (
          <div className="bg-[#FFB300]/10 border border-[#FFB300]/40 rounded-xl px-3.5 py-2.5 text-[13px]">
            <p className="m-0 font-bold text-[#FFB300]">New user limit</p>
            <p className="m-0 mt-1 text-[#F0FDF4]/80">
              This borrower is capped at {fmtKES(borrowerLimit)}. Approving more
              will automatically raise their ongoing limit to match.
            </p>
          </div>
        ) : (
          <p className="m-0 text-[#A9C4BE] text-[13px]">
            This borrower&apos;s limit is {fmtKES(borrowerLimit)}. The requested
            amount is within it.
          </p>
        )}

        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input
            type="checkbox"
            checked={override}
            onChange={(e) => setOverride(e.target.checked)}
            disabled={submitting}
            className="w-[18px] h-[18px] accent-[#00BFA5] disabled:opacity-60"
          />
          Override the approved amount for this loan
        </label>

        {override && (
          <div>
            <label
              htmlFor="approvedAmount"
              className="block text-[13px] font-semibold mb-1.5"
            >
              Approved amount (KES)
            </label>
            <input
              id="approvedAmount"
              type="number"
              min={1000}
              max={100000}
              step={500}
              value={amount}
              onChange={(e) => setAmount(e.target.value)}
              disabled={submitting}
              className="w-full h-12 rounded-xl border border-white/45 bg-white/5 text-white px-3.5 text-[15px] disabled:opacity-60"
            />

            <div className="text-[#A9C4BE] text-xs mt-2 flex flex-col gap-0.5">
              <div className="flex justify-between">
                <span>Interest ({Math.round(INTEREST_RATE * 100)}%)</span>
                <span>{fmtKES(previewInterest)}</span>
              </div>
              <div className="flex justify-between">
                <span>Total to repay</span>
                <b className="text-[#7FF0DC]">{fmtKES(previewTotal)}</b>
              </div>
              {willBumpLimit && (
                <div className="mt-1 text-[#FFB300] font-semibold">
                  This will raise the borrower&apos;s limit to {fmtKES(previewAmount)}.
                </div>
              )}
            </div>
          </div>
        )}

        <div className="flex gap-2 justify-end pt-2">
          <button
            onClick={onClose}
            disabled={submitting}
            className="px-4 h-11 rounded-xl border-2 border-[#00BFA5] text-[#F0FDF4] font-bold text-sm disabled:opacity-50"
          >
            Cancel
          </button>
          <button
            onClick={handleConfirm}
            disabled={submitting || invalidOverride}
            className="px-5 h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold text-sm disabled:opacity-60 inline-flex items-center gap-2"
          >
            <Check size={15} />
            {submitting ? "Approving…" : "Approve"}
          </button>
        </div>
      </div>
    </div>
  );
}