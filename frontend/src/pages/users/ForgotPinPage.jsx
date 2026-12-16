// src/pages/users/ForgotPinPage.jsx
//
// Two-step PIN reset: request code by email → enter code + new PIN.
// On success, redirect to /login (all sessions were invalidated server-side).

import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Mail, KeyRound, ArrowLeft, CheckCircle2 } from "lucide-react";
import { apiFetch } from "../../utils/api";
import { toast } from "sonner";

export default function ForgotPinPage() {
  const navigate = useNavigate();

  const [step, setStep] = useState("request");  // "request" | "reset"
  const [email, setEmail] = useState("");
  const [otp, setOtp] = useState("");
  const [newPin, setNewPin] = useState("");
  const [confirmPin, setConfirmPin] = useState("");
  const [err, setErr] = useState("");
  const [submitting, setSubmitting] = useState(false);

  async function requestCode(e) {
    e.preventDefault();
    if (!email.trim() || !email.includes("@")) {
      return setErr("Enter the email you registered with.");
    }
    setErr("");
    setSubmitting(true);
    try {
      await apiFetch("/api/auth/forgot-pin", {
        method: "POST",
        body: JSON.stringify({ email: email.trim().toLowerCase() }),
      });
      toast.success("If that email is registered, a code has been sent.");
      setStep("reset");
    } catch (e) {
      setErr(e.message || "Could not send code.");
    } finally {
      setSubmitting(false);
    }
  }

  async function resetPin(e) {
    e.preventDefault();
    if (otp.length !== 6) return setErr("Enter the 6-digit code.");
    if (newPin.length < 4) return setErr("PIN must be at least 4 characters.");
    if (newPin !== confirmPin) return setErr("PINs don't match.");

    setErr("");
    setSubmitting(true);
    try {
      await apiFetch("/api/auth/reset-pin", {
        method: "POST",
        body: JSON.stringify({
          email: email.trim().toLowerCase(),
          otp,
          new_password: newPin,
        }),
      });
      toast.success("PIN reset. Sign in with your new PIN.");
      navigate("/login", { replace: true });
    } catch (e) {
      setErr(e.message || "Could not reset PIN.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-[#04120F] text-[#F0FDF4] font-sans flex items-center justify-center px-5">
      <div className="w-full max-w-[440px] flex flex-col gap-6">

        <Link
          to="/login"
          className="text-sm text-[#A9C4BE] hover:text-white inline-flex items-center gap-2 w-fit"
        >
          <ArrowLeft size={14} /> Back to sign in
        </Link>

        <div className="flex items-center gap-3">
          <img src="/logob.png" alt="BorrowBee" className="w-10 h-10 rounded-full" />
          <div>
            <div className="text-lg font-extrabold">BorrowBee</div>
            <div className="text-xs text-[#A9C4BE]">Reset your PIN</div>
          </div>
        </div>

        {step === "request" ? (
          <form onSubmit={requestCode} className="flex flex-col gap-4">
            <div>
              <h1 className="text-2xl font-extrabold m-0">Forgot your PIN?</h1>
              <p className="text-[#A9C4BE] text-sm mt-1 m-0">
                Enter the email you signed up with. We&apos;ll send you a 6-digit
                code to reset your PIN.
              </p>
            </div>

            <div>
              <label htmlFor="email" className="block text-sm font-semibold mb-1.5">
                Email
              </label>
              <div className="relative">
                <Mail size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8DA9A3] pointer-events-none" />
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  placeholder="you@example.com"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  disabled={submitting}
                  className="w-full h-12 rounded-xl border border-white/20 bg-transparent pl-10 pr-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            {err && <p className="text-red-400 text-sm font-semibold m-0">{err}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="h-[52px] rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold text-base hover:brightness-105 transition disabled:opacity-60"
            >
              {submitting ? "Sending…" : "Send code"}
            </button>
          </form>
        ) : (
          <form onSubmit={resetPin} className="flex flex-col gap-4">
            <div>
              <h1 className="text-2xl font-extrabold m-0">Enter your code</h1>
              <p className="text-[#A9C4BE] text-sm mt-1 m-0">
                We sent a 6-digit code to <b className="text-white">{email}</b>.
                It expires in 15 minutes.
              </p>
            </div>

            <div>
              <label htmlFor="otp" className="block text-sm font-semibold mb-1.5">
                Reset code
              </label>
              <div className="relative">
                <KeyRound size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-[#8DA9A3] pointer-events-none" />
                <input
                  id="otp"
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="123456"
                  value={otp}
                  onChange={(e) => setOtp(e.target.value.replace(/\D/g, "").slice(0, 6))}
                  disabled={submitting}
                  className="w-full h-12 rounded-xl border border-white/20 bg-transparent pl-10 pr-4 text-white placeholder-white/30 text-[18px] tracking-[8px] font-mono focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
                />
              </div>
            </div>

            <div>
              <label htmlFor="newPin" className="block text-sm font-semibold mb-1.5">
                New PIN
              </label>
              <input
                id="newPin"
                type="password"
                autoComplete="new-password"
                placeholder="At least 4 digits"
                value={newPin}
                onChange={(e) => setNewPin(e.target.value)}
                disabled={submitting}
                className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
              />
            </div>

            <div>
              <label htmlFor="confirmPin" className="block text-sm font-semibold mb-1.5">
                Confirm new PIN
              </label>
              <input
                id="confirmPin"
                type="password"
                autoComplete="new-password"
                placeholder="Type it again"
                value={confirmPin}
                onChange={(e) => setConfirmPin(e.target.value)}
                disabled={submitting}
                className="w-full h-12 rounded-xl border border-white/20 bg-transparent px-4 text-white placeholder-white/30 text-[15px] focus:outline-none focus:border-[#00BFA5] transition-colors disabled:opacity-60"
              />
            </div>

            {err && <p className="text-red-400 text-sm font-semibold m-0">{err}</p>}

            <button
              type="submit"
              disabled={submitting}
              className="h-[52px] rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold text-base hover:brightness-105 transition disabled:opacity-60 inline-flex items-center justify-center gap-2"
            >
              <CheckCircle2 size={18} />
              {submitting ? "Resetting…" : "Reset PIN"}
            </button>

            <button
              type="button"
              onClick={() => { setStep("request"); setOtp(""); setNewPin(""); setConfirmPin(""); setErr(""); }}
              className="text-sm text-[#A9C4BE] hover:text-white"
            >
              Use a different email
            </button>
          </form>
        )}
      </div>
    </div>
  );
}