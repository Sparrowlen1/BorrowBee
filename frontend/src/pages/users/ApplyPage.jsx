// src/pages/users/ApplyPage.jsx
//
// - Reads borrower + limit from useUserAuth
// - Reads interestPct / termDays / newBorrowerLimit from /api/settings/public
// - Slider is capped at the borrower's current limit
// - "Request more than my limit" checkbox unlocks a custom number input
//   (up to 100,000). Requests above the limit show as "Above limit" in the
//   admin queue; when approved, the backend auto-bumps the borrower's limit.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Download,
  Upload,
  ShieldCheck,
  User,
  Phone,
  CreditCard,
} from "lucide-react";
import { useToast } from "../../context/ToastContext";
import { useLoan } from "../../context/LoanContext";
import { useUserAuth } from "../../auth/UserAuthContext";
import { apiFetch } from "../../utils/api";
import { NEW_USER_LIMIT, INTEREST_RATE, LOAN_TERM_DAYS } from "../../utils/constants";

const fmtKES = (n) => `KES ${Number(n || 0).toLocaleString("en-KE")}`;

const MAX_CUSTOM = 100000;

const clsInput =
  "w-full h-12 rounded-xl border border-white/45 bg-white/5 text-white px-3.5 text-[15px] placeholder:text-[#8DA9A3]";
const clsLabel = "block text-[13px] font-semibold mb-1.5";
const clsBtnPrimary =
  "min-h-12 rounded-2xl bg-[#FFB300] text-[#0F172A] font-extrabold text-[15px] px-5 inline-flex items-center justify-center gap-2 hover:brightness-105 disabled:opacity-60 disabled:cursor-not-allowed transition";
const clsBtnOutline =
  "min-h-12 rounded-2xl border-2 border-[#00BFA5] text-[#F0FDF4] font-extrabold text-[15px] px-5 inline-flex items-center justify-center gap-2 hover:bg-white/5 disabled:opacity-60 transition";

export default function ApplyPage() {
  const navigate = useNavigate();
  const toast = useToast();
  const { create } = useLoan();
  const { borrower } = useUserAuth();

  // Loan terms — read from settings so admin can change them at runtime
  const [terms, setTerms] = useState({
    interestPct:      Math.round(INTEREST_RATE * 100),
    termDays:         LOAN_TERM_DAYS,
    newBorrowerLimit: NEW_USER_LIMIT,
  });

  useEffect(() => {
    apiFetch("/api/settings/public")
      .then((d) => {
        if (d?.loan_terms) {
          setTerms({
            interestPct:      Number(d.loan_terms.interestPct)      || terms.interestPct,
            termDays:         Number(d.loan_terms.termDays)          || terms.termDays,
            newBorrowerLimit: Number(d.loan_terms.newBorrowerLimit)  || terms.newBorrowerLimit,
          });
        }
      })
      .catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Per-borrower limit: prefer user row, fall back to global default
  const LIMIT = (borrower?.limit && Number(borrower.limit) > 0)
    ? Number(borrower.limit)
    : terms.newBorrowerLimit;

  const [amount, setAmount] = useState(LIMIT);

  // Re-sync slider when LIMIT changes
  useEffect(() => {
    setAmount((a) => Math.min(a || LIMIT, LIMIT));
  }, [LIMIT]);

  // ---- Custom request state ----
  const [customRequest, setCustomRequest] = useState(false);
  const [customAmount,  setCustomAmount]  = useState("");

  function toggleCustomRequest(e) {
    const checked = e.target.checked;
    setCustomRequest(checked);
    // Prefill the custom input with the current slider value on first enable.
    if (checked && !customAmount) {
      setCustomAmount(String(amount));
    }
  }

  // Effective amount used everywhere for display, calc, and submit
  const requestedAmount = customRequest
    ? (customAmount === "" ? 0 : Number(customAmount) || 0)
    : amount;

  const [guarantor, setGuarantor] = useState({
    name: "",
    idNumber: "",
    phone: "",
    relationship: "",
  });
  const [file, setFile] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");

  const interest = Math.round(requestedAmount * (terms.interestPct / 100));
  const total    = requestedAmount + interest;

  const setG = (key) => (e) =>
    setGuarantor((g) => ({ ...g, [key]: e.target.value }));

  const handleDownload = () => {
    const link = document.createElement("a");
    link.href = "/BorrowBee-Loan-Agreement.pdf";
    link.download = "BorrowBee-Agreement-Blank.pdf";
    document.body.appendChild(link);
    link.click();
    link.remove();
    toast("Downloaded. Fill, sign, and upload the signed copy.");
  };

  const handleFileChange = (e) => {
    const f = e.target.files?.[0] || null;
    if (f && f.size > 3 * 1024 * 1024) {
      setError("The signed file is over 3 MB. Please compress it or re-scan.");
      e.target.value = "";
      return;
    }
    setError("");
    setFile(f);
  };

  const handleSubmit = async () => {
    if (!borrower) {
      setError("Sign in again to submit your application.");
      return;
    }
    if (customRequest) {
      if (requestedAmount <= 0) {
        setError("Enter the custom amount you need.");
        return;
      }
      if (requestedAmount > MAX_CUSTOM) {
        setError(`Maximum loan amount is KES ${MAX_CUSTOM.toLocaleString("en-KE")}.`);
        return;
      }
    }
    if (
      !guarantor.name.trim() ||
      !guarantor.idNumber.trim() ||
      !guarantor.phone.trim()
    ) {
      setError("Add your guarantor's name, ID number and phone.");
      return;
    }
    if (!file) {
      setError("Upload your signed agreement to continue.");
      return;
    }

    setError("");
    setSubmitting(true);

    try {
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

      await create({
        borrowerName: borrower.name,
        idNumber:     borrower.idNumber,
        phone:        borrower.phone || "",
        amount:       requestedAmount,
        guarantor: {
          name:         guarantor.name.trim(),
          idNumber:     guarantor.idNumber.trim(),
          phone:        guarantor.phone.trim(),
          relationship: guarantor.relationship.trim() || "—",
        },
        agreementUrl: dataUrl,
      });

      toast("Submitted. The lender has been notified.");
      navigate("/app/waiting", { replace: true });
    } catch (e) {
      setError(e.message || "Could not submit. Try again.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex flex-col gap-4">
      {/* Header */}
      <div className="flex justify-between items-center gap-3 flex-wrap">
        <div>
          <h2 className="text-2xl font-extrabold m-0">Apply for a loan</h2>
          <p className="text-[#A9C4BE] text-[13px] leading-relaxed mt-1 m-0">
            Two steps. Your status updates here automatically.
          </p>
        </div>
      </div>

      {/* Step indicators */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
        {["1 Amount", "2 Agreement", "3 Review", "4 Payout"].map((label, i) => (
          <div
            key={label}
            className={`border-t-4 pt-2 text-[13px] font-semibold ${
              i === 0
                ? "border-[#00BFA5] text-white"
                : i === 1
                ? "border-[#FFB300] text-white"
                : "border-white/15 text-[#A9C4BE]"
            }`}
          >
            {label}
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-4">
        {/* ---- Main card ---- */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-4 min-w-0">

          {/* ================= Step 1: Amount ================= */}
          <div className="flex flex-col gap-3">
            <h3 className="text-[17px] font-extrabold m-0">
              How much do you need?
            </h3>

            <div className="text-[40px] font-extrabold leading-none">
              {fmtKES(requestedAmount)}
            </div>

            <input
              type="range"
              min={500}
              max={LIMIT}
              step={500}
              value={amount}
              onChange={(e) => setAmount(Number(e.target.value))}
              disabled={customRequest}
              className="w-full accent-[#00BFA5] h-8 disabled:opacity-40"
              aria-label="Loan amount"
            />

            <div className="flex justify-between text-[13px] text-[#A9C4BE]">
              <span>KES 500</span>
              <span>Limit {fmtKES(LIMIT)}</span>
            </div>

            <p className="text-[#A9C4BE] text-[13px] m-0">
              Your limit is {fmtKES(LIMIT)}. Repaying on time raises it.
            </p>

            {/* ---- Custom request toggle ---- */}
            <div className="border-t border-white/10 pt-3 mt-1 flex flex-col gap-2.5">
              <label className="flex items-center gap-2 cursor-pointer">
                <input
                  type="checkbox"
                  checked={customRequest}
                  onChange={toggleCustomRequest}
                  className="w-4 h-4 accent-[#FFB300]"
                />
                <span className="text-sm font-semibold">
                  Request more than my limit
                </span>
              </label>

              {customRequest && (
                <div className="flex flex-col gap-2">
                  <label htmlFor="customAmount" className="text-[13px] font-semibold">
                    Custom amount (KES)
                  </label>
                  <input
                    id="customAmount"
                    type="number"
                    min={500}
                    max={MAX_CUSTOM}
                    value={customAmount}
                    onChange={(e) => setCustomAmount(e.target.value)}
                    placeholder="Enter amount in KES"
                    className={clsInput}
                  />
                  {requestedAmount > LIMIT && (
                    <p className="text-[#FFB300] text-xs m-0">
                      Above your limit of {fmtKES(LIMIT)}. The lender will review this request.
                    </p>
                  )}
                </div>
              )}
            </div>
          </div>

          {/* ================= Step 2: Guarantor + PDF + upload ================= */}
          <div className="border-t border-white/10 pt-4 flex flex-col gap-4">
            <h3 className="text-[17px] font-extrabold m-0">Sign your agreement</h3>

            <div className="flex flex-col gap-2">
              <p className={clsLabel}>1. Guarantor details</p>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="relative">
                  <User
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8DA9A3] pointer-events-none"
                  />
                  <input
                    className={`${clsInput} pl-10`}
                    placeholder="Guarantor full name"
                    aria-label="Guarantor full name"
                    value={guarantor.name}
                    onChange={setG("name")}
                  />
                </div>
                <input
                  className={clsInput}
                  placeholder="Guarantor ID number"
                  aria-label="Guarantor ID number"
                  inputMode="numeric"
                  value={guarantor.idNumber}
                  onChange={setG("idNumber")}
                />
                <div className="relative">
                  <Phone
                    size={15}
                    className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8DA9A3] pointer-events-none"
                  />
                  <input
                    className={`${clsInput} pl-10`}
                    placeholder="Guarantor phone"
                    aria-label="Guarantor phone"
                    inputMode="tel"
                    value={guarantor.phone}
                    onChange={setG("phone")}
                  />
                </div>
                <input
                  className={clsInput}
                  placeholder="Relationship to you (e.g. brother)"
                  aria-label="Relationship to you"
                  value={guarantor.relationship}
                  onChange={setG("relationship")}
                />
              </div>
            </div>

            <div className="flex flex-col gap-2">
              <p className={clsLabel}>2. Download your agreement</p>
              <button
                type="button"
                onClick={handleDownload}
                className={`${clsBtnOutline} self-start`}
              >
                <Download size={16} />
                Download blank agreement (PDF)
              </button>
              <p className="text-[#A9C4BE] text-[13px] m-0">
                Print the PDF, fill in the blank lines with your details and your guarantor's details, then sign it. You, your guarantor, and a witness must sign the last page.
              </p>
            </div>

            <div className="flex flex-col gap-2">
              <label htmlFor="signedFile" className={clsLabel}>
                3. Upload the signed agreement
              </label>
              <input
                id="signedFile"
                type="file"
                accept="application/pdf,image/*"
                onChange={handleFileChange}
                className="w-full rounded-xl border border-white/45 bg-white/5 text-white px-3.5 py-2.5 text-sm file:mr-3 file:py-2 file:px-3 file:rounded-lg file:border-0 file:text-xs file:font-bold file:bg-[#00BFA5] file:text-[#0F172A]"
              />
              {file && (
                <p className="text-[#7FF0DC] text-xs m-0 flex items-center gap-1.5">
                  <Upload size={12} />
                  {file.name} · {Math.max(1, Math.round(file.size / 1024))} KB
                </p>
              )}
            </div>

            <p
              className="text-[#FCA5A5] text-[13px] font-semibold min-h-[18px] m-0"
              role="alert"
            >
              {error}
            </p>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={submitting}
              className={`${clsBtnPrimary} self-start`}
            >
              <ShieldCheck size={16} />
              {submitting ? "Submitting…" : "Submit for review"}
            </button>
          </div>
        </div>

        {/* ---- Side summary ---- */}
        <div className="bg-white/5 border border-white/10 rounded-2xl p-5 flex flex-col gap-3">
          <h3 className="text-[17px] font-extrabold m-0">Loan summary</h3>
          <div className="flex justify-between gap-2 text-sm">
            <span className="text-[#A9C4BE]">Amount</span>
            <b>{fmtKES(requestedAmount)}</b>
          </div>
          <div className="flex justify-between gap-2 text-sm">
            <span className="text-[#A9C4BE]">Interest ({terms.interestPct}%)</span>
            <b>{fmtKES(interest)}</b>
          </div>
          <div className="flex justify-between gap-2 text-sm">
            <span className="text-[#A9C4BE]">Total to repay</span>
            <b className="text-[#7FF0DC]">{fmtKES(total)}</b>
          </div>
          <div className="flex justify-between gap-2 text-sm">
            <span className="text-[#A9C4BE]">Repay within</span>
            <b>{terms.termDays} days</b>
          </div>
          <p className="text-[#A9C4BE] text-[13px] m-0 mt-1">
            No hidden fees. Your payment is detected automatically.
          </p>

          <div className="border-t border-white/10 pt-3 flex flex-col gap-2 text-[13px] text-[#A9C4BE]">
            <p className="m-0 flex items-center gap-1.5">
              <CreditCard size={12} /> {terms.interestPct}% flat · {terms.termDays}-day term
            </p>
            <p className="m-0 flex items-center gap-1.5">
              <ShieldCheck size={12} /> Guarantor required
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}