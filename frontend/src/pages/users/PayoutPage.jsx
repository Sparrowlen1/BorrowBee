// src/pages/users/PayoutPage.jsx
//
// Borrower enters their M-Pesa number after the loan is APPROVED.
// Submitting POSTs to /api/loans/:id/payout-number → sets payout_submitted_at.
// The number is then flagged on /admin/requests for the developer to confirm.
//
// While APPROVED, this page polls the backend every 4s. The moment the
// developer confirms disbursement → status becomes DISBURSED → the page
// swaps to a "Money sent!" confirmation screen.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Phone,
  Check,
  Clock,
  RefreshCw,
  CheckCircle2,
  ArrowRight,
  MessageCircle,
} from "lucide-react";
import { loanApi } from "../../api/loanApi";
import { useToast } from "../../context/ToastContext";
import { K } from "../../utils/constants";

const fmtDate = (iso) => {
  if (!iso) return "—";
  return new Date(iso).toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
};

const fmtDateTime = (iso) => {
  if (!iso) return "";
  const d = new Date(iso);
  return d.toLocaleString("en-GB", {
    day: "numeric", month: "short",
    hour: "2-digit", minute: "2-digit",
  });
};

export default function PayoutPage() {
  const navigate = useNavigate();
  const toast = useToast();

  const [loan, setLoan] = useState(null);
  const [loading, setLoading] = useState(true);
  const [phone, setPhone] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [editing, setEditing] = useState(false);

  // ---------- initial load ----------
  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const data = await loanApi.listLoans();
        if (!alive) return;
        const approved = data.find((l) => l.status === "APPROVED");
        if (!approved) {
          navigate("/app", { replace: true });
          return;
        }
        setLoan(approved);
        setPhone(approved.payoutPhone || approved.phone || "");
      } catch (e) {
        toast(e?.message || "Could not load loan");
        navigate("/app", { replace: true });
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => { alive = false; };
  }, [navigate, toast]);

  // ---------- poll for disbursement while APPROVED ----------
  useEffect(() => {
    if (!loan?.id || loan.status !== "APPROVED") return;

    let stopped = false;

    const tick = async () => {
      try {
        const loans = await loanApi.listLoans();
        if (stopped) return;
        const updated = loans.find((l) => l.id === loan.id);
        if (!updated) return;

        if (updated.status !== loan.status) {
          setLoan(updated);
          if (updated.status === "DISBURSED") {
            toast("Money sent to your M-Pesa!");
          }
        }
      } catch {
        /* silent — next tick will retry */
      }
    };

    tick();
    const t = setInterval(tick, 4000);
    return () => {
      stopped = true;
      clearInterval(t);
    };
  }, [loan?.id, loan?.status, toast]);

  async function handleSubmit() {
    const clean = phone.replace(/\D/g, "");
    if (!/^(07|01)\d{8}$/.test(clean)) {
      return setError("Enter a valid 10-digit M-Pesa number, e.g. 0712345678");
    }
    setError("");
    setSubmitting(true);
    try {
      const updated = await loanApi.submitPayoutNumber(loan.id, clean);
      setLoan(updated);
      setEditing(false);
      toast("Payout number submitted.");
    } catch (e) {
      const msg = (e?.message || "").toLowerCase();
      const isAuthError =
        e?.status === 403 ||
        msg.includes("different account") ||
        msg.includes("only the borrower");

      if (isAuthError) {
        setError(e.message);
        setTimeout(() => navigate("/login", { replace: true }), 1500);
        return;
      }
      setError(e?.message || "Could not submit");
    } finally {
      setSubmitting(false);
    }
  }

  if (loading) {
    return (
      <div className="bg-white/5 border border-white/10 rounded-2xl p-8 text-center text-[#A9C4BE]">
        Loading…
      </div>
    );
  }

  if (!loan) return null;

  // ============================================================
  // STATE 1: DISBURSED → "Money sent!" confirmation
  // ============================================================
  if (loan.status === "DISBURSED") {
    const amountSent = loan.approvedAmount ?? loan.amount;
    const dueStr = fmtDate(loan.dueDate);

    return (
      <div className="w-full max-w-[640px] mx-auto mt-4 flex flex-col gap-5">

        {/* Big celebration card */}
        <div className="bg-gradient-to-br from-[#004D40] via-[#003B33] to-[#00261F] border-2 border-[#00BFA5] rounded-[24px] p-8 flex flex-col items-center gap-4 text-center relative overflow-hidden shadow-[0_20px_60px_rgba(0,191,165,0.25)]">
          <img
            src="/logob.png"
            alt=""
            className="absolute right-[-40px] top-[-20px] w-[240px] h-[240px] opacity-10 pointer-events-none mix-blend-screen"
          />

          <div className="w-20 h-20 rounded-full bg-[#00BFA5] grid place-items-center relative z-10 shadow-[0_0_40px_rgba(0,191,165,0.6)]">
            <CheckCircle2 size={44} className="text-[#0F172A]" strokeWidth={2.5} />
          </div>

          <div className="relative z-10">
            <h1 className="text-3xl font-extrabold text-white m-0">Money sent!</h1>
            <p className="text-[#CFE8DC] mt-2 m-0 text-sm">
              Your loan has been disbursed.
            </p>
          </div>

          <div className="text-[52px] font-extrabold text-white leading-none relative z-10">
            {K(amountSent)}
          </div>

          <div className="bg-black/30 rounded-xl px-4 py-2 text-sm relative z-10">
            <span className="text-[#A9C4BE]">To M-Pesa </span>
            <b className="text-white tracking-wider">{loan.payoutPhone}</b>
          </div>
        </div>

        {/* Details card */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4">

          <div className="flex gap-3 items-start">
            <Phone size={16} className="text-[#00BFA5] flex-none mt-0.5" />
            <p className="text-sm text-[#E0F2EE] m-0 leading-relaxed">
              Check your phone — M-Pesa will send you an SMS confirming the deposit.
              If you don&apos;t see it within a few minutes, dial <b>*334#</b> to
              check your balance.
            </p>
          </div>

          <div className="border-t border-white/10" />

          <div className="flex gap-3 items-start">
            <Clock size={16} className="text-[#00BFA5] flex-none mt-0.5" />
            <p className="text-sm text-[#E0F2EE] m-0 leading-relaxed">
              Your 30-day repayment window starts today. You&apos;ll repay{" "}
              <b className="text-white">{K(loan.totalDue)}</b> by{" "}
              <b className="text-white">{dueStr}</b>.
            </p>
          </div>

          {loan.disbursedAt && (
            <>
              <div className="border-t border-white/10" />
              <div className="flex justify-between text-xs text-[#A9C4BE]">
                <span>Sent on</span>
                <span>{fmtDateTime(loan.disbursedAt)}</span>
              </div>
            </>
          )}
        </div>

        {/* Primary CTA */}
        <button
          onClick={() => { window.location.href = "/app"; }}
          className="w-full min-h-12 rounded-2xl bg-[#FFB300] text-[#0F172A] font-extrabold text-base inline-flex items-center justify-center gap-2 hover:brightness-105 transition"
        >
          View my loan
          <ArrowRight size={18} />
        </button>

        {/* Secondary CTA */}
        <button
          onClick={() => { window.location.href = "/app/help"; }}
          className="w-full min-h-11 rounded-2xl border border-white/15 text-[#A9C4BE] font-semibold text-sm inline-flex items-center justify-center gap-2 hover:bg-white/5 transition"
        >
          <MessageCircle size={14} />
          Didn&apos;t receive it? Message support
        </button>
      </div>
    );
  }

  // ============================================================
  // STATE 2: APPROVED + payout submitted → waiting screen
  // ============================================================
  if (loan.payoutSubmittedAt && !editing) {
    return (
      <div className="w-full max-w-[640px] mx-auto mt-4 flex flex-col gap-4">

        <div className="bg-[#004D40] border border-[#00BFA5]/20 rounded-[24px] p-6 md:p-8 relative overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.2)]">
          <img
            src="/logob.png"
            alt=""
            className="absolute right-[-30px] top-[-10px] w-[200px] h-[200px] opacity-10 pointer-events-none mix-blend-screen"
          />
          <p className="text-[15px] text-[#CFE8DC] relative z-10 mb-1">
            Loan approved
          </p>
          <div className="text-[44px] font-extrabold leading-none text-white relative z-10">
            {K(loan.amount)}
          </div>
          <div className="relative z-10 mt-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold px-3 py-1 rounded-full bg-[#FFB300]/20 text-[#FFB300]">
            <Clock size={13} />
            Payout number submitted — waiting for confirmation
          </div>
        </div>

        <div className="bg-white/5 border border-white/10 rounded-[24px] p-6 md:p-8 flex flex-col gap-4">
          <div>
            <h2 className="text-xl font-extrabold m-0">Payout details</h2>
            <p className="text-[#A9C4BE] text-[13px] leading-relaxed mt-1 m-0">
              The lender will send {K(loan.amount)} to this M-Pesa number.
              This usually happens within a few minutes of approval.
            </p>
          </div>

          <div className="bg-[#00BFA5]/10 border border-dashed border-[#00BFA5]/40 rounded-xl px-4 py-3 flex justify-between items-center">
            <div>
              <p className="text-xs text-[#A9C4BE] m-0">M-Pesa number</p>
              <b className="block text-xl font-extrabold text-white tracking-wider mt-1">
                {loan.payoutPhone}
              </b>
              <p className="text-[11px] text-[#A9C4BE] m-0 mt-1">
                Submitted {fmtDate(loan.payoutSubmittedAt)}
              </p>
            </div>
            <Check size={20} className="text-[#00BFA5]" />
          </div>

          <div className="flex gap-2.5 items-center text-[12px] text-[#A9C4BE]">
            <RefreshCw size={12} className="animate-spin" />
            Checking for updates automatically every few seconds…
          </div>

          <button
            onClick={() => { setEditing(true); setPhone(loan.payoutPhone || ""); }}
            className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5 w-fit inline-flex items-center gap-2"
          >
            <RefreshCw size={14} />
            Change number
          </button>
        </div>

        <p className="text-[#A9C4BE] text-[12px] text-center m-0">
          We&apos;ll notify you the moment the lender confirms and sends the money.
        </p>
      </div>
    );
  }

  // ============================================================
  // STATE 3: APPROVED, no payout submitted yet → form
  // ============================================================
  return (
    <div className="w-full max-w-[640px] mx-auto mt-4 flex flex-col gap-4">

      <div className="bg-[#004D40] border border-[#00BFA5]/20 rounded-[24px] p-6 md:p-8 relative overflow-hidden shadow-[0_10px_40px_rgba(0,0,0,0.2)]">
        <img
          src="/logob.png"
          alt=""
          className="absolute right-[-30px] top-[-10px] w-[200px] h-[200px] opacity-10 pointer-events-none mix-blend-screen"
        />
        <p className="text-[15px] text-[#CFE8DC] relative z-10 mb-1">
          Approved — enter your M-Pesa number
        </p>
        <div className="text-[44px] font-extrabold leading-none text-white relative z-10">
          {K(loan.amount)}
        </div>
        <div className="relative z-10 mt-3 inline-flex items-center gap-1.5 text-[13px] font-extrabold px-3 py-1 rounded-full bg-[#00BFA5] text-[#0F172A]">
          <Check size={13} />
          Ready for payout
        </div>
      </div>

      <div className="bg-white/5 border border-white/10 rounded-[24px] p-6 md:p-8 flex flex-col gap-5">

        <div>
          <h2 className="text-xl font-extrabold m-0">Where should we send your money?</h2>
          <p className="text-[#A9C4BE] text-[13px] leading-relaxed mt-1 m-0">
            Enter the M-Pesa number you want to be paid on. Your lender will
            confirm the payout within minutes.
          </p>
        </div>

        <div>
          <label htmlFor="payoutPhone" className="block text-[14px] font-semibold mb-2">
            M-Pesa phone number
          </label>
          <div className="relative">
            <Phone
              size={15}
              className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8DA9A3] pointer-events-none"
            />
            <input
              id="payoutPhone"
              type="tel"
              inputMode="tel"
              placeholder="0712345678"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              disabled={submitting}
              className="w-full h-12 rounded-xl border border-white/20 bg-transparent pl-10 pr-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
            />
          </div>
          <p className="text-[#A9C4BE] text-[12px] mt-1.5 m-0">
            Must be 10 digits starting with 07 or 01, e.g. 0712345678
          </p>
        </div>

        {error && (
          <p className="text-[#FCA5A5] text-sm font-semibold m-0" role="alert">
            {error}
          </p>
        )}

        <div className="flex gap-2.5 flex-wrap">
          <button
            onClick={handleSubmit}
            disabled={submitting}
            className="min-h-12 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-6 inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed"
          >
            <Check size={16} />
            {submitting ? "Submitting…" : "Submit payout number"}
          </button>

          {editing && (
            <button
              onClick={() => { setEditing(false); setError(""); }}
              disabled={submitting}
              className="min-h-12 rounded-xl border border-white/20 text-white font-bold px-5 disabled:opacity-50"
            >
              Cancel
            </button>
          )}
        </div>
      </div>
    </div>
  );
}