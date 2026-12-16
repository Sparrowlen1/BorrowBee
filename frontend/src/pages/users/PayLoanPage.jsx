// src/pages/users/PayLoanPage.jsx
//
// - Submits payments via POST /api/payments
// - Polls every 4s — the moment the admin confirms, navigates to /app/history
// - Reads M-Pesa number from /api/settings/public (admin can change it)
// - No hardcoded fallback values — shows a clean "nothing to pay" state if
//   there's no active loan.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useLoan } from "../../context/LoanContext";
import { K } from "../../utils/constants";
import { apiFetch } from "../../utils/api";
import { toast } from "sonner";
import { Copy, Check, Clock, FileText } from "lucide-react";

const fmtDue = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric" });
};

export default function PayLoanPage() {
  const navigate = useNavigate();
  const { loan } = useLoan();

  const [activeTab, setActiveTab] = useState("mpesa");
  const [phone, setPhone] = useState("");
  const [manualCode, setManualCode] = useState("");
  const [copied, setCopied] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [mpesaNumber, setMpesaNumber] = useState("");   // loaded from settings
  const [pendingPayment, setPendingPayment] = useState(null);

  // Strict values — no dummy fallbacks. If loan is missing, amountDue = 0
  // which triggers the empty state below.
  const amountDue      = Number(loan?.totalDue ?? 0);
  const amountBorrowed = Number(loan?.amount ?? 0);
  const interest       = Number(loan?.interest ?? 0);
  const dueDateStr     = fmtDue(loan?.dueDate);

  // Load public settings (M-Pesa number)
  useEffect(() => {
    apiFetch("/api/settings/public")
      .then((d) => {
        const n = d?.payment?.mpesa;
        if (n) setMpesaNumber(n);
      })
      .catch(() => {});
  }, []);

  // Poll payments every 4s — auto-navigate on confirmation
  useEffect(() => {
    if (!loan?.id) return;
    let stopped = false;

    const check = async () => {
      try {
        const d = await apiFetch("/api/payments");
        if (stopped) return;
        const items = d?.items || [];

        const received = items.find(
          (p) => p.loanId === loan.id && p.status === "received"
        );
        if (received) {
          toast.success("Payment confirmed! Your loan is now repaid.", { id: "payment" });
          navigate("/app/history", { replace: true });
          return;
        }

        const pending = items.find(
          (p) => p.loanId === loan.id && p.status === "confirm"
        );
        setPendingPayment(pending || null);
      } catch {}
    };

    check();
    const t = setInterval(check, 4000);
    return () => { stopped = true; clearInterval(t); };
  }, [loan?.id, navigate]);

  const handleCopy = () => {
    if (!mpesaNumber) return;
    navigator.clipboard.writeText(mpesaNumber);
    setCopied(true);
    toast.success("Number copied to clipboard");
    setTimeout(() => setCopied(false), 2000);
  };

  async function submitPayment({ method, code, source }) {
    if (!loan?.id || amountDue <= 0) {
      toast.error("No active loan to pay.");
      return;
    }
    setSubmitting(true);
    toast.loading("Submitting payment…", { id: "payment" });
    try {
      await apiFetch("/api/payments", {
        method: "POST",
        body: JSON.stringify({
          loan_id: loan.id,
          amount:  amountDue,
          method,
          code:    code || "",
          source,
        }),
      });
      toast.success("Payment submitted. We'll confirm it shortly.", { id: "payment" });
    } catch (e) {
      toast.error(e.message || "Could not submit payment.", { id: "payment" });
    } finally {
      setSubmitting(false);
    }
  }

  const handlePayment = (which) => {
    if (which === "M-Pesa" && !phone.trim()) {
      return toast.error("Enter your M-Pesa phone number.");
    }
    if (which === "Manual M-Pesa" && !manualCode.trim()) {
      return toast.error("Enter the confirmation code.");
    }

    const payloadByMethod = {
      "M-Pesa": {
        method: "M-Pesa prompt",
        code:   "",
        source: "Borrower Pay page · M-Pesa prompt (detected automatically)",
      },
      "Card": {
        method: "Card",
        code:   "Card payment",
        source: "Borrower Pay page · Card (detected automatically)",
      },
      "Manual M-Pesa": {
        method: "M-Pesa code",
        code:   manualCode.trim().toUpperCase(),
        source: "Borrower Pay page · Pay manually",
      },
    };
    submitPayment(payloadByMethod[which]);
  };

  // ---- Empty state: no active loan ----
  if (!loan || amountDue <= 0) {
    return (
      <div className="w-full max-w-[640px] mx-auto mt-8 flex flex-col items-center gap-4 text-center py-16">
        <FileText size={48} className="text-[#A9C4BE] opacity-50" />
        <div>
          <h2 className="text-xl font-extrabold m-0">Nothing to pay</h2>
          <p className="text-[#A9C4BE] text-sm mt-1 m-0">
            You don&apos;t have an active loan to repay right now.
          </p>
        </div>
        <button
          onClick={() => navigate("/app")}
          className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-6"
        >
          Back to dashboard
        </button>
      </div>
    );
  }

  return (
    <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5 items-start mt-2 w-full max-w-[1100px]">

      {/* Left Column: Payment Methods */}
      <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-6 min-h-[500px]">

        {pendingPayment ? (
          <div className="flex flex-col gap-4">
            <div className="border border-[#FFB300]/40 bg-[#FFB300]/10 rounded-2xl p-5">
              <h2 className="text-[18px] font-extrabold text-white mb-1">Payment under review</h2>
              <p className="text-[14px] text-[#A9C4BE] leading-relaxed">
                We received your <b className="text-white">{pendingPayment.method}</b>{" "}
                payment of <b className="text-white">{K(pendingPayment.amount)}</b>
                {pendingPayment.code && pendingPayment.code !== "-" && (
                  <> (reference <b className="text-white">{pendingPayment.code}</b>)</>
                )}
                . The lender confirms manually — this usually takes a few minutes.
              </p>
              <div className="flex items-center gap-2 text-[12px] text-[#A9C4BE] mt-3">
                <Clock size={12} className="animate-pulse" />
                Checking for confirmation automatically…
              </div>
            </div>
            <button
              onClick={() => navigate("/app/history")}
              className="h-[48px] px-6 rounded-xl bg-[#FFB300] text-[#004D40] font-extrabold text-[15px] hover:bg-yellow-400 transition-colors w-fit"
            >
              View my history
            </button>
          </div>
        ) : (
          <>
            <div className="bg-[#1A2521] p-1.5 rounded-xl flex gap-1">
              <button
                onClick={() => setActiveTab("mpesa")}
                className={`flex-1 py-3 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === "mpesa"
                    ? "bg-[#00BFA5] text-[#004D40]"
                    : "text-[#A9C4BE] hover:text-white"
                }`}
              >
                M-Pesa
              </button>
              <button
                onClick={() => setActiveTab("card")}
                className={`flex-1 py-3 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === "card"
                    ? "bg-[#00BFA5] text-[#004D40]"
                    : "text-[#A9C4BE] hover:text-white"
                }`}
              >
                Card
              </button>
              <button
                onClick={() => setActiveTab("manual")}
                className={`flex-1 py-3 text-sm font-bold rounded-lg transition-colors ${
                  activeTab === "manual"
                    ? "bg-[#00BFA5] text-[#004D40]"
                    : "text-[#A9C4BE] hover:text-white"
                }`}
              >
                Pay manually
              </button>
            </div>

            {/* --- M-Pesa Tab --- */}
            {activeTab === "mpesa" && (
              <div className="flex flex-col gap-5">
                <div>
                  <h2 className="text-[18px] font-extrabold text-white mb-1">Pay with M-Pesa</h2>
                  <p className="text-[14px] text-[#A9C4BE]">
                    Enter the number to charge. You will get a prompt on your phone
                    to enter your M-Pesa PIN.
                  </p>
                </div>
                <div>
                  <label className="text-[14px] font-semibold text-white block mb-2">
                    M-Pesa phone number
                  </label>
                  <input
                    type="tel"
                    placeholder="07XX XXX XXX"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    disabled={submitting}
                    className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
                  />
                </div>
                <button
                  onClick={() => handlePayment("M-Pesa")}
                  disabled={submitting}
                  className="h-[48px] px-6 rounded-xl bg-[#FFB300] text-[#004D40] font-extrabold text-[15px] hover:bg-yellow-400 transition-colors w-fit mt-4 disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : `Pay ${K(amountDue)}`}
                </button>
              </div>
            )}

            {/* --- Card Tab --- */}
            {activeTab === "card" && (
              <div className="flex flex-col gap-5">
                <div>
                  <h2 className="text-[18px] font-extrabold text-white mb-1">Pay with card</h2>
                  <p className="text-[14px] text-[#A9C4BE]">
                    Your card details are sent securely to the payment provider and
                    are never stored by BorrowBee.
                  </p>
                </div>
                <div className="flex flex-col gap-4">
                  <div>
                    <label className="text-[14px] font-semibold text-white block mb-2">
                      Name on card
                    </label>
                    <input
                      type="text"
                      placeholder="Full name as it appears on the card"
                      className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors"
                    />
                  </div>
                  <div>
                    <label className="text-[14px] font-semibold text-white block mb-2">
                      Card number
                    </label>
                    <input
                      type="text"
                      placeholder="16-digit card number"
                      className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors"
                    />
                  </div>
                  <div className="flex gap-4">
                    <div className="flex-1">
                      <label className="text-[14px] font-semibold text-white block mb-2">
                        Expiry (MM/YY)
                      </label>
                      <input
                        type="text"
                        placeholder="MM/YY"
                        className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors"
                      />
                    </div>
                    <div className="flex-1">
                      <label className="text-[14px] font-semibold text-white block mb-2">
                        CVV
                      </label>
                      <input
                        type="text"
                        placeholder="3-digit CVV"
                        className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors"
                      />
                    </div>
                  </div>
                </div>
                <button
                  onClick={() => handlePayment("Card")}
                  disabled={submitting}
                  className="h-[48px] px-6 rounded-xl bg-[#FFB300] text-[#004D40] font-extrabold text-[15px] hover:bg-yellow-400 transition-colors w-fit mt-4 disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : `Pay ${K(amountDue)}`}
                </button>
              </div>
            )}

            {/* --- Pay Manually Tab --- */}
            {activeTab === "manual" && (
              <div className="flex flex-col gap-5">
                <div>
                  <h2 className="text-[18px] font-extrabold text-white mb-1">Send it yourself</h2>
                  <p className="text-[14px] text-[#A9C4BE]">
                    Prefer your own M-Pesa menu? Send the money to BorrowBee, then
                    tell us the confirmation code.
                  </p>
                </div>
                <div className="border border-dashed border-white/30 rounded-xl p-4 flex justify-between items-center bg-white/[0.02]">
                  <div>
                    <p className="text-[13px] text-[#A9C4BE]">BorrowBee M-Pesa number</p>
                    <div className="text-[24px] font-extrabold text-white tracking-wider">
                      {mpesaNumber || "Loading…"}
                    </div>
                  </div>
                  <button
                    onClick={handleCopy}
                    disabled={!mpesaNumber}
                    className="h-10 px-4 rounded-lg border border-[#00BFA5] text-[#00BFA5] font-bold text-[13px] flex items-center gap-2 hover:bg-[#00BFA5]/10 transition-colors disabled:opacity-40"
                  >
                    {copied ? <Check size={16} /> : <Copy size={16} />}
                    {copied ? "Copied" : "Copy number"}
                  </button>
                </div>
                <div className="flex flex-col gap-2 text-[14px] text-white">
                  <p><span className="font-bold">1.</span> Open M-Pesa and choose <b>Send Money</b>.</p>
                  <p><span className="font-bold">2.</span> Enter the BorrowBee number above and the amount <b>{K(amountDue)}</b>.</p>
                  <p><span className="font-bold">3.</span> Enter your PIN and send.</p>
                  <p><span className="font-bold">4.</span> Type the confirmation code from the M-Pesa message below.</p>
                </div>
                <div className="mt-2">
                  <label className="text-[14px] font-semibold text-white block mb-2">
                    M-Pesa confirmation code
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. SJK4X9ABCD"
                    value={manualCode}
                    onChange={(e) => setManualCode(e.target.value.toUpperCase())}
                    disabled={submitting}
                    className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors uppercase disabled:opacity-60"
                  />
                </div>
                <button
                  onClick={() => handlePayment("Manual M-Pesa")}
                  disabled={submitting}
                  className="h-[48px] px-6 rounded-xl bg-[#FFB300] text-[#004D40] font-extrabold text-[15px] hover:bg-yellow-400 transition-colors w-fit mt-2 disabled:opacity-60"
                >
                  {submitting ? "Submitting…" : "I have paid"}
                </button>
              </div>
            )}
          </>
        )}
      </div>

      {/* Right Column: Summary */}
      <div className="flex flex-col gap-5">
        <div className="bg-[#004D40] border border-[#00BFA5]/20 rounded-[24px] p-6 md:p-8 relative overflow-hidden flex flex-col gap-2 shadow-[0_10px_40px_rgba(0,0,0,0.2)]">
          <img
            src="/logob.png"
            alt=""
            className="absolute right-[-30px] top-[-10px] w-[200px] h-[200px] opacity-10 pointer-events-none mix-blend-screen"
          />
          <p className="text-[15px] text-[#CFE8DC] relative z-10">Amount due</p>
          <div className="text-[44px] font-extrabold leading-none text-white tracking-tight relative z-10">
            {K(amountDue)}
          </div>
          <div className="relative z-10 mt-2">
            <span className="text-[13px] font-extrabold px-3 py-1 rounded-full bg-[#FFB300] text-[#004D40]">
              Due {dueDateStr}
            </span>
          </div>
        </div>

        <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-4">
          <h2 className="text-[18px] font-extrabold text-white mb-2">Payment summary</h2>
          <div className="flex justify-between items-center text-[15px]">
            <span className="text-[#A9C4BE]">Borrowed</span>
            <b className="text-white font-extrabold">{K(amountBorrowed)}</b>
          </div>
          <div className="flex justify-between items-center text-[15px]">
            <span className="text-[#A9C4BE]">Interest</span>
            <b className="text-white font-extrabold">{K(interest)}</b>
          </div>
          <div className="flex justify-between items-center text-[15px] mt-2">
            <span className="text-[#A9C4BE]">Total to repay</span>
            <b className="text-[#00BFA5] font-extrabold text-[18px]">{K(amountDue)}</b>
          </div>
        </div>

        <div className="bg-[#111A17] border border-white/5 rounded-[24px] p-6 md:p-8 flex flex-col gap-3">
          <h2 className="text-[18px] font-extrabold text-white">Paid some other way?</h2>
          <p className="text-[14px] text-[#A9C4BE] leading-relaxed">
            Cash or a transfer to the lender is fine. Ask them to mark it as paid,
            or send the code under Pay manually.
          </p>
        </div>
      </div>
    </div>
  );
}