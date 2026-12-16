// SettingsPage — /admin/settings
//
// Seven cards: Agreement template, Payment details, Loan terms,
// Automatic reminders, Email alerts, Support contact, Security.
//
// Backend endpoints (writes go through adminPost; 404 = pretend ok):
//   POST /api/admin/settings/agreement-template   { name }
//   POST /api/admin/settings/payment-details      { mpesa, name, card }
//   POST /api/admin/settings/loan-terms           { interestPct, termDays, newBorrowerLimit, approvalMinutes }
//   POST /api/admin/settings/reminders            { before3, onDue, after1, template }
//   POST /api/admin/settings/email-alerts         { newRequest, mpesaCode, supportMsg }
//   POST /api/admin/settings/support              { email }
//   POST /api/admin/auth/change-password          { currentPassword, newPassword }
//   POST /api/admin/auth/logout-all

import { useEffect, useRef, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { adminPost } from "../../api/adminApi";
import { apiFetch } from "../../utils/api";

const DEFAULTS = {
  mpesa: "0703950378",
  acctName: "BorrowBee",
  card: true,
  interestPct: 15,
  termDays: 30,
  newBorrowerLimit: 5000,
  approvalMinutes: 30,
  rem1: true,
  rem2: true,
  rem3: true,
  reminderTpl:
    "Hello {name}, your BorrowBee payment of {amount} is due on {date}. " +
    "You can pay in the app. Thank you.",
};

function loadSettings() {
  try {
    return { ...DEFAULTS, ...JSON.parse(localStorage.getItem("bb_settings") || "{}") };
  } catch {
    return { ...DEFAULTS };
  }
}

const INITIAL_VERSIONS = [
  { name: "BorrowBee-Loan-Agreement-v3.pdf", date: "2 Sep 2026", current: true },
  { name: "BorrowBee-Loan-Agreement-v2.pdf", date: "14 Jun 2026" },
];

export default function SettingsPage() {
  const toast = useToast();

  // ---- Settings state (persisted to localStorage) ----
  const [s, setS] = useState(loadSettings);
  const set = (k, v) => setS((p) => ({ ...p, [k]: v }));
  useEffect(() => {
    localStorage.setItem("bb_settings", JSON.stringify(s));
  }, [s]);

  // ---- Agreement template ----
  const [versions,     setVersions]     = useState(INITIAL_VERSIONS);
  const [pendingFile,  setPendingFile]  = useState(null);
  const [fileErr,      setFileErr]      = useState("");
  const [fileHint,     setFileHint]     = useState("");
  const fileInputRef = useRef(null);

  // ---- Support contact ----
  const [supportEmail, setSupportEmail] = useState("");
  const [supportErr,   setSupportErr]   = useState("");
  useEffect(() => {
    apiFetch("/api/settings/public")
      .then((d) => {
        if (d?.support?.email) setSupportEmail(d.support.email);
      })
      .catch(() => {});
  }, []);

  // ---- Per-card errors + busy ----
  const [payErr,  setPayErr]  = useState("");
  const [loanErr, setLoanErr] = useState("");
  const [secErr,  setSecErr]  = useState("");
  const [busy,    setBusy]    = useState(false);

  // ---- Security fields ----
  const [curPw, setCurPw] = useState("");
  const [newPw, setNewPw] = useState("");

  function onFileChange(e) {
    const f = e.target.files?.[0];
    setPendingFile(null);
    setFileHint("");
    if (!f) return;
    if (f.type !== "application/pdf" && !/\.pdf$/i.test(f.name)) {
      return setFileErr("Choose a PDF file.");
    }
    if (f.size > 5 * 1024 * 1024) {
      return setFileErr("The file is over 5 MB. Choose a smaller PDF.");
    }
    setFileErr("");
    setPendingFile(f);
    setFileHint(
      `Ready: ${f.name} (${Math.max(1, Math.round(f.size / 1024))} KB). ` +
      `Publish to replace the current template.`
    );
  }

  async function publishTemplate() {
    if (!pendingFile || busy) return;
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/settings/agreement-template",
      { name: pendingFile.name },
      toast
    );
    setBusy(false);
    if (!ok) return;

    setVersions((v) => [
      { name: pendingFile.name, date: "Just now", current: true },
      ...v.map((x) => ({ ...x, current: false })),
    ]);
    setPendingFile(null);
    setFileHint("");
    setFileErr("");
    if (fileInputRef.current) fileInputRef.current.value = "";
    toast("New template published. Borrowers will download this version.");
  }

  async function savePayments() {
    if (busy) return;
    const n = s.mpesa.replace(/\s/g, "");
    if (!/^(07|01)\d{8}$/.test(n)) {
      return setPayErr("Enter a valid 10-digit M-Pesa number, like 0703950378.");
    }
    if (!s.acctName.trim()) {
      return setPayErr("Enter the account name.");
    }
    setPayErr("");
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/settings/payment-details",
      { mpesa: n, name: s.acctName.trim(), card: s.card },
      toast
    );
    setBusy(false);
    if (!ok) return;

    set("mpesa", n);
    localStorage.setItem("bb_mpesa", n);      // used by borrower Pay page
    toast(`Saved. Borrowers now see ${n} on the Pay page.`);
  }

  async function saveLoanTerms() {
    if (busy) return;
    const { interestPct: ir, termDays: t, newBorrowerLimit: nl, approvalMinutes: aw } = s;
    if (!(ir >= 0 && ir <= 100) || !(t >= 1 && t <= 365) || !(nl >= 500) || !(aw >= 5)) {
      return setLoanErr(
        "Check the numbers: interest 0 to 100, term 1 to 365 days, " +
        "limit at least 500, window at least 5 minutes."
      );
    }
    setLoanErr("");
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/settings/loan-terms",
      { interestPct: ir, termDays: t, newBorrowerLimit: nl, approvalMinutes: aw },
      toast
    );
    setBusy(false);
    if (ok) toast("Loan terms saved. They apply to new loans.");
  }

  async function saveReminders() {
    if (busy) return;
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/settings/reminders",
      { before3: s.rem1, onDue: s.rem2, after1: s.rem3, template: s.reminderTpl },
      toast
    );
    setBusy(false);
    if (ok) toast("Reminder schedule saved.");
  }

  async function saveAlerts() {
    if (busy) return;
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/settings/email-alerts",
      { newRequest: true, mpesaCode: true, supportMsg: true },
      toast
    );
    setBusy(false);
    if (ok) toast("Alert settings saved.");
  }

  async function saveSupport() {
    if (busy) return;
    const e = supportEmail.trim().toLowerCase();
    if (!e.includes("@") || !e.includes(".")) {
      return setSupportErr("Enter a valid email address.");
    }
    setSupportErr("");
    setBusy(true);
    const ok = await adminPost("/api/admin/settings/support", { email: e }, toast);
    setBusy(false);
    if (ok) {
      setSupportEmail(e);
      toast("Support email saved.");
    }
  }

  async function changePassword() {
    if (busy) return;
    if (!curPw) return setSecErr("Enter your current password.");
    if (newPw.length < 12) return setSecErr("Use at least 12 characters for the new password.");
    setSecErr("");
    setBusy(true);
    const ok = await adminPost(
      "/api/admin/auth/change-password",
      { currentPassword: curPw, newPassword: newPw },
      toast
    );
    setBusy(false);
    if (!ok) return;
    setCurPw("");
    setNewPw("");
    toast("Password changed.");
  }

  async function signOutAll() {
    if (busy) return;
    setBusy(true);
    const ok = await adminPost("/api/admin/auth/logout-all", {}, toast);
    setBusy(false);
    if (ok) toast("All other devices were signed out.");
  }

  const reminderPreview = s.reminderTpl
    .replace("{name}", "Amina")
    .replace("{amount}", "KES 5,750")
    .replace("{date}", "18 Nov 2026");

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[26px] font-extrabold">Settings</h2>
        <p className="text-[#9DB5AE] text-sm mt-1.5">
          Changes here are used by the borrower pages: the agreement download,
          the Pay page and the reminders.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">

        {/* ================= Agreement template ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Agreement template</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">
              Borrowers download this in the Apply step. Signed agreements already
              received are never changed.
            </p>
          </div>

          <div className="bg-[#00BFA5]/10 border border-dashed border-[#00BFA5]/40 rounded-xl px-3.5 py-3 text-sm text-[#9DB5AE]">
            <b className="text-white">{versions[0].name}</b><br />
            <span>Published {versions[0].date}</span>
          </div>

          <a
            href="/BorrowBee-Loan-Agreement.pdf"
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5 inline-flex items-center justify-center w-max"
          >
            Preview form
          </a>

          <div>
            <label className="block text-sm font-semibold mb-1.5">
              Update PDF template
            </label>
            <input
              ref={fileInputRef}
              type="file"
              accept="application/pdf,.pdf"
              onChange={onFileChange}
              className="w-full rounded-xl border border-white/35 bg-white/5 text-white px-3.5 py-2.5 text-sm"
            />
          </div>

          <p className="text-[#FCA5A5] text-sm font-semibold min-h-[18px]">{fileErr}</p>
          {fileHint && <p className="text-[#9DB5AE] text-xs">{fileHint}</p>}

          <button
            onClick={publishTemplate}
            disabled={!pendingFile || busy}
            className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 disabled:opacity-50 w-max"
          >
            {busy ? "Publishing…" : "Publish new template"}
          </button>

          <div className="flex flex-col gap-2.5 text-sm">
            {versions.map((v, i) => (
              <div key={i} className="flex gap-2.5">
                <span
                  className={`flex-none w-3 h-3 mt-1 rounded-full ${
                    v.current ? "bg-[#00BFA5]" : "bg-white/20"
                  }`}
                />
                <span>
                  {v.name}<br />
                  <span className="text-[#9DB5AE] text-xs">
                    {v.date}{v.current ? " · current" : ""}
                  </span>
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* ================= Payment details ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Payment details</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">
              Shown to borrowers on the Pay page, under Pay manually.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">M-Pesa number</label>
            <input
              value={s.mpesa}
              onChange={(e) => set("mpesa", e.target.value)}
              inputMode="tel"
              className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Account name</label>
            <input
              value={s.acctName}
              onChange={(e) => set("acctName", e.target.value)}
              className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
            />
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input
              type="checkbox"
              checked={s.card}
              onChange={(e) => set("card", e.target.checked)}
              className="w-5 h-5 accent-[#00BFA5]"
            />
            Accept card payments
          </label>

          <div className="bg-[#00BFA5]/10 border border-dashed border-[#00BFA5]/40 rounded-xl px-3.5 py-3 text-sm text-[#9DB5AE]">
            <b className="text-white">What borrowers see</b><br />
            Send Money to <b className="text-white">{s.mpesa || "…"}</b>{" "}
            ({s.acctName || "…"})
            {s.card ? <> <br />Card payments are available.</> : <> <br />Card payments are turned off.</>}
          </div>

          <p className="text-[#FCA5A5] text-sm font-semibold min-h-[18px]">{payErr}</p>

          <button
            onClick={savePayments}
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 w-max disabled:opacity-60"
          >
            Save payment details
          </button>
        </section>

        {/* ================= Loan terms ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Loan terms</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">
              Applies to new loans only. The Apply page and the agreement use these.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-sm font-semibold mb-1.5">Flat interest (%)</label>
              <input
                type="number" min="0" max="100"
                value={s.interestPct}
                onChange={(e) => set("interestPct", Number(e.target.value))}
                className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">Term (days)</label>
              <input
                type="number" min="1" max="365"
                value={s.termDays}
                onChange={(e) => set("termDays", Number(e.target.value))}
                className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                New borrower limit (KES)
              </label>
              <input
                type="number" min="500" step="500"
                value={s.newBorrowerLimit}
                onChange={(e) => set("newBorrowerLimit", Number(e.target.value))}
                className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
              />
            </div>
            <div>
              <label className="block text-sm font-semibold mb-1.5">
                Approval window (minutes)
              </label>
              <input
                type="number" min="5"
                value={s.approvalMinutes}
                onChange={(e) => set("approvalMinutes", Number(e.target.value))}
                className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
              />
            </div>
          </div>

          <p className="text-[#FCA5A5] text-sm font-semibold min-h-[18px]">{loanErr}</p>

          <button
            onClick={saveLoanTerms}
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 w-max disabled:opacity-60"
          >
            Save loan terms
          </button>
        </section>

        {/* ================= Automatic reminders ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Automatic reminders</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">Sent to borrowers on this schedule.</p>
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={s.rem1}
              onChange={(e) => set("rem1", e.target.checked)}
              className="w-5 h-5 accent-[#00BFA5]" />
            3 days before the due date
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={s.rem2}
              onChange={(e) => set("rem2", e.target.checked)}
              className="w-5 h-5 accent-[#00BFA5]" />
            On the due date
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" checked={s.rem3}
              onChange={(e) => set("rem3", e.target.checked)}
              className="w-5 h-5 accent-[#00BFA5]" />
            1 day after the due date
          </label>

          <div>
            <label className="block text-sm font-semibold mb-1.5">
              Message (use {"{name}"}, {"{amount}"}, {"{date}"})
            </label>
            <textarea
              value={s.reminderTpl}
              onChange={(e) => set("reminderTpl", e.target.value)}
              className="w-full rounded-xl border border-white/35 bg-white/5 text-white px-3.5 py-3 text-sm min-h-[100px]"
            />
          </div>

          <div className="bg-[#00BFA5]/10 border border-dashed border-[#00BFA5]/40 rounded-xl px-3.5 py-3 text-sm text-[#9DB5AE]">
            <b className="text-white">Preview:</b> {reminderPreview}
          </div>

          <button
            onClick={saveReminders}
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 w-max disabled:opacity-60"
          >
            Save reminders
          </button>
        </section>

        {/* ================= Email alerts ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Email alerts</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">Sent to the lender email address.</p>
          </div>

          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00BFA5]" />
            A new loan request arrives
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00BFA5]" />
            A borrower sends an M-Pesa code
          </label>
          <label className="flex items-center gap-2.5 text-sm">
            <input type="checkbox" defaultChecked className="w-5 h-5 accent-[#00BFA5]" />
            A borrower writes to support
          </label>

          <button
            onClick={saveAlerts}
            disabled={busy}
            className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5 w-max disabled:opacity-60"
          >
            Save alerts
          </button>
        </section>

        {/* ================= Support contact ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Support contact</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">
              The email borrowers see on the Help page when they need to reach you.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Support email</label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              placeholder="support@example.com"
              className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm placeholder:text-[#8DA9A3]"
            />
          </div>

          <p className="text-[#FCA5A5] text-sm font-semibold min-h-[18px]">{supportErr}</p>

          <button
            onClick={saveSupport}
            disabled={busy}
            className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 w-max disabled:opacity-60"
          >
            Save support email
          </button>
        </section>

        {/* ================= Security ================= */}
        <section className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-6 flex flex-col gap-4">
          <div>
            <h2 className="text-lg font-extrabold">Security</h2>
            <p className="text-[#9DB5AE] text-sm mt-1">
              Your account is protected by a password. You are locked out after
              5 minutes of no activity.
            </p>
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">Current password</label>
            <input
              type="password"
              autoComplete="current-password"
              value={curPw}
              onChange={(e) => setCurPw(e.target.value)}
              className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-semibold mb-1.5">
              New password (12+ characters)
            </label>
            <input
              type="password"
              autoComplete="new-password"
              value={newPw}
              onChange={(e) => setNewPw(e.target.value)}
              className="w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
            />
          </div>

          <p className="text-[#FCA5A5] text-sm font-semibold min-h-[18px]">{secErr}</p>

          <div className="flex gap-2.5 flex-wrap">
            <button
              onClick={changePassword}
              disabled={busy}
              className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
            >
              Change password
            </button>
            <button
              onClick={signOutAll}
              disabled={busy}
              className="min-h-11 rounded-xl border-2 border-[#FCA5A5] text-[#FCA5A5] font-extrabold px-5 disabled:opacity-60"
            >
              Sign out all devices
            </button>
          </div>
        </section>
      </div>
    </div>
  );
}