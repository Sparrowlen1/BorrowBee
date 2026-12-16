// PaymentsPage — /admin/payments
//
// Lists payments waiting for confirmation, received, and overdue.
// Each row can be confirmed, rejected, marked paid, or sent a reminder.
//
// Backend endpoints:
//   GET  /api/admin/payments
//   POST /api/admin/payments/:id/confirm | /reject | /paid | /remind
//   GET  /api/payments/:id/receipt           (PDF download — same URL the borrower uses)

import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { adminGet, adminPost, refreshAdminCounts } from "../../api/adminApi";
import { apiFetchBlob } from "../../utils/api";
import { K } from "../../utils/constants";

const SAMPLE = [
  { id: "p1", name: "Amina Wanjiru",  nid: "12345678", amount: 5750, method: "M-Pesa code",   code: "SJK4X9ABCD", at: "5 min ago",  status: "confirm",  due: "18 Nov 2026", src: "Borrower Pay page · Pay manually" },
  { id: "p2", name: "Peter Langat",   nid: "34567812", amount: 3450, method: "M-Pesa code",   code: "QWE8R7TYUI", at: "32 min ago", status: "confirm",  due: "20 Nov 2026", src: "Borrower Pay page · Pay manually" },
  { id: "p3", name: "Brian Otieno",   nid: "23456789", amount: 5750, method: "M-Pesa prompt", code: "RKL2M8NPQ1", at: "Just now",   status: "received", due: "18 Nov 2026", src: "Borrower Pay page · M-Pesa prompt (detected automatically)" },
  { id: "p4", name: "Faith Wanjiku",  nid: "35792468", amount: 3450, method: "Card",          code: "Card ending 4242", at: "2 h ago", status: "received", due: "17 Nov 2026", src: "Borrower Pay page · Card (detected automatically)" },
  { id: "p5", name: "John Kamau",     nid: "13572468", amount: 5750, method: "Not paid yet",  code: "-",          at: "Due 28 Oct", status: "overdue",  due: "28 Oct 2026", src: "Loan due date passed", late: 3 },
  { id: "p6", name: "Mercy Achieng",  nid: "28461937", amount: 4600, method: "Not paid yet",  code: "-",          at: "Due 29 Oct", status: "overdue",  due: "29 Oct 2026", src: "Loan due date passed", late: 2 },
];

const LBL = {
  confirm:  "To confirm",
  received: "Received",
  overdue:  "Overdue",
  rejected: "Rejected",
};

const BADGE = {
  confirm:  "bg-[#FFB300] text-[#0F172A]",
  received: "bg-[#00BFA5]/20 text-[#7FF0DC]",
  overdue:  "bg-[#FCA5A5] text-[#450A0A]",
  rejected: "bg-white/10 text-[#9DB5AE]",
};

const TABS = [
  ["all",      "All"],
  ["confirm",  "To confirm"],
  ["received", "Received"],
  ["overdue",  "Overdue"],
];

export default function PaymentsPage() {
  const toast = useToast();

  const [items,    setItems]    = useState([]);
  const [loading,  setLoading]  = useState(true);
  const [cur,      setCur]      = useState(null);
  const [flt,      setFlt]      = useState("all");
  const [busy,     setBusy]     = useState(false);
  const [remind,   setRemind]   = useState(false);
  const [remindMsg, setRemindMsg] = useState("");
  const [remindCh,  setRemindCh]  = useState("SMS and in-app");
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    (async () => {
      setItems(await adminGet("/api/admin/payments", SAMPLE));
      setLoading(false);
    })();
  }, []);

  const counts   = (s) => items.filter((p) => p.status === s).length;
  const filtered = items.filter((p) => flt === "all" || p.status === flt);
  const curItem  = items.find((x) => x.id === cur);
  const received = items
    .filter((p) => p.status === "received")
    .reduce((a, p) => a + p.amount, 0);

  async function doAction(action) {
    if (!curItem || busy) return;
    const p = curItem;

    if (action === "remind") {
      setRemind(true);
      setRemindMsg(
        `Hello ${p.name.split(" ")[0]}, a friendly reminder that your ` +
        `BorrowBee payment of ${K(p.amount)} was due on ${p.due}. ` +
        `Please pay in the app or to the BorrowBee M-Pesa number. Thank you.`
      );
      return;
    }

    if (action === "send") {
      setBusy(true);
      const ok = await adminPost(
        `/api/admin/payments/${p.id}/remind`,
        { message: remindMsg, channel: remindCh },
        toast
      );
      setBusy(false);
      if (ok) {
        setRemind(false);
        toast(`Reminder sent to ${p.name}.`);
      }
      return;
    }

    const next = {
      confirm: { status: "received", msg: "Payment confirmed. The loan is marked paid." },
      reject:  { status: "rejected", msg: "Rejected. The borrower will be asked to check the code." },
      paid:    { status: "received", msg: "Marked as paid." },
    }[action];
    if (!next) return;

    setBusy(true);
    const ok = await adminPost(`/api/admin/payments/${p.id}/${action}`, {}, toast);
    setBusy(false);
    if (!ok) return;

    setItems((list) =>
      list.map((x) =>
        x.id === p.id
          ? { ...x, status: next.status, src: action === "paid" ? "Marked paid by you" : x.src }
          : x
      )
    );
    refreshAdminCounts();
    toast(next.msg);
  }

  // ---- Download receipt (real PDF from backend) ----
  async function downloadReceipt() {
    if (!curItem || downloading) return;
    const paymentId = curItem.id;
    // Sample rows have string ids like "p3" — can't fetch from API. Skip.
    if (typeof paymentId !== "number") {
      toast("Receipt download works once this payment comes from the server.");
      return;
    }
    setDownloading(true);
    try {
      const res = await apiFetchBlob(`/api/payments/${paymentId}/receipt`);
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || "Could not download receipt");
      }
      const blob = await res.blob();
      const url  = URL.createObjectURL(blob);
      const a    = document.createElement("a");
      a.href     = url;
      a.download = `BorrowBee-Receipt-RCPT-${String(paymentId).padStart(8, "0")}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      toast("Receipt downloaded.");
    } catch (e) {
      toast(e.message || "Could not download receipt");
    } finally {
      setDownloading(false);
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[26px] font-extrabold">Payments</h2>
        <p className="text-[#9DB5AE] text-sm mt-1.5">
          Confirm payments, mark loans as paid and send reminders. Items appear here
          when borrowers pay or send a code on the Pay page.
        </p>
      </div>

      {/* --- Summary cards --- */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-3.5">
        <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-4">
          <span className="text-[#9DB5AE] text-xs font-semibold">Received</span>
          <b className="block text-2xl mt-1">{K(received)}</b>
        </div>
        <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-4">
          <span className="text-[#9DB5AE] text-xs font-semibold">Waiting for you to confirm</span>
          <b className="block text-2xl mt-1 text-[#FFB300]">{counts("confirm")}</b>
        </div>
        <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-4">
          <span className="text-[#9DB5AE] text-xs font-semibold">Overdue</span>
          <b className="block text-2xl mt-1 text-[#FCA5A5]">{counts("overdue")}</b>
        </div>
      </div>

      {/* --- Filter tabs --- */}
      <div className="flex gap-1.5 bg-[#0F1E1C] border border-white/10 rounded-2xl p-2 overflow-x-auto">
        {TABS.map(([k, label]) => {
          const n = k === "all" ? items.length : counts(k);
          return (
            <button
              key={k}
              onClick={() => { setFlt(k); setCur(null); setRemind(false); }}
              className={`flex-1 min-w-[110px] min-h-[54px] rounded-xl font-bold text-[15px] px-3.5 ${
                flt === k
                  ? "bg-[#00BFA5] text-[#0F172A] font-extrabold"
                  : "text-[#9DB5AE] hover:text-white"
              }`}
            >
              {label} ({n})
            </button>
          );
        })}
      </div>

      {/* --- List + detail split --- */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,420px)_1fr] gap-5 items-start">

        {/* Left: list */}
        <div className="flex flex-col gap-2.5">
          {loading ? (
            <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-8 text-center text-[#9DB5AE]">
              Loading…
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-8 text-center text-[#9DB5AE]">
              No payments match this filter.
            </div>
          ) : (
            filtered.map((p) => (
              <button
                key={p.id}
                onClick={() => { setCur(p.id); setRemind(false); }}
                className={`flex flex-col gap-1.5 text-left w-full bg-[#0F1E1C] border rounded-2xl px-4 py-3.5 transition-colors ${
                  cur === p.id
                    ? "border-[#00BFA5] bg-[#0E2A26]"
                    : "border-white/10 hover:border-[#00BFA5]/50"
                }`}
              >
                <div className="flex justify-between gap-2 items-center">
                  <b className="text-[15px]">
                    {p.name}
                    {p.isNew && (
                      <span className="ml-1.5 text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#FFB300] text-[#0F172A]">
                        New
                      </span>
                    )}
                  </b>
                  <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${BADGE[p.status]}`}>
                    {LBL[p.status]}
                  </span>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-[#9DB5AE] text-xs">{p.method} · {p.at}</span>
                  <b className="text-sm">{K(p.amount)}</b>
                </div>
              </button>
            ))
          )}
        </div>

        {/* Right: detail */}
        <div
          className={`bg-[#13201E] border border-white/10 rounded-2xl p-6 min-h-[480px] flex flex-col gap-4 ${
            !curItem ? "items-center justify-center text-[#9DB5AE]" : ""
          }`}
        >
          {!curItem ? (
            <>
              <svg className="w-10 h-10" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
                <path d="M3 7a2 2 0 0 1 2-2h12v4" />
                <rect x="3" y="7" width="18" height="13" rx="2" />
                <circle cx="16.5" cy="13.5" r="1.2" />
              </svg>
              <p className="text-sm">Select a payment to review it.</p>
            </>
          ) : (
            <>
              <div className="flex justify-between gap-3 items-start">
                <div>
                  <h2 className="text-[22px] font-extrabold">{curItem.name}</h2>
                  <p className="text-[#9DB5AE] text-xs mt-1">ID {curItem.nid}</p>
                </div>
                <span className={`text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${BADGE[curItem.status]}`}>
                  {LBL[curItem.status]}
                </span>
              </div>

              <div className="text-[40px] font-extrabold leading-none">
                {K(curItem.amount)}
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Method</span>
                  <b className="text-sm break-words">{curItem.method}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Code or reference</span>
                  <b className="text-sm break-words">{curItem.code}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">When</span>
                  <b className="text-sm">{curItem.at}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Loan due date</span>
                  <b className="text-sm">
                    {curItem.due}
                    {curItem.late ? ` · ${curItem.late} days late` : ""}
                  </b>
                </div>
              </div>

              <div className="bg-[#00BFA5]/10 border border-dashed border-[#00BFA5]/40 rounded-xl px-3.5 py-3 text-sm text-[#9DB5AE]">
                <b className="text-white">Where this came from:</b> {curItem.src}
              </div>

              {curItem.status === "confirm" && (
                <div className="bg-[#FFB300]/10 border border-[#FFB300]/40 rounded-xl px-3.5 py-3 text-sm leading-relaxed">
                  Open your M-Pesa messages and check that <b>{curItem.code}</b> arrived
                  for <b>{K(curItem.amount)}</b> from this borrower&apos;s number. Then confirm.
                </div>
              )}

              <div className="flex gap-2.5 flex-wrap">
                {curItem.status === "confirm" && (
                  <>
                    <button
                      onClick={() => doAction("confirm")}
                      disabled={busy}
                      className="min-h-11 rounded-xl bg-[#00BFA5] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
                    >
                      {busy ? "Working…" : "Confirm payment"}
                    </button>
                    <button
                      onClick={() => doAction("reject")}
                      disabled={busy}
                      className="min-h-11 rounded-xl border-2 border-[#FCA5A5] text-[#FCA5A5] font-extrabold px-5 disabled:opacity-60"
                    >
                      Reject
                    </button>
                  </>
                )}
                {curItem.status === "overdue" && (
                  <>
                    <button
                      onClick={() => doAction("remind")}
                      disabled={busy}
                      className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
                    >
                      Send reminder
                    </button>
                    <button
                      onClick={() => doAction("paid")}
                      disabled={busy}
                      className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5 disabled:opacity-60"
                    >
                      Mark as paid
                    </button>
                  </>
                )}
                {curItem.status === "received" && (
                  <button
                    onClick={downloadReceipt}
                    disabled={downloading}
                    className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5 disabled:opacity-60 inline-flex items-center gap-2"
                  >
                    {downloading ? "Downloading…" : "Download receipt"}
                  </button>
                )}
              </div>

              {remind && curItem.status === "overdue" && (
                <div>
                  <label className="block text-sm font-semibold mb-1.5">Reminder message</label>
                  <textarea
                    value={remindMsg}
                    onChange={(e) => setRemindMsg(e.target.value)}
                    className="w-full rounded-xl border border-white/35 bg-white/5 text-white px-3.5 py-3 text-sm min-h-[100px]"
                  />
                  <div className="flex gap-2.5 mt-2.5 items-center flex-wrap">
                    <select
                      value={remindCh}
                      onChange={(e) => setRemindCh(e.target.value)}
                      className="rounded-xl border border-white/35 bg-white/5 text-white px-3.5 h-11 text-sm"
                    >
                      <option className="text-black">SMS and in-app</option>
                      <option className="text-black">SMS only</option>
                      <option className="text-black">In-app only</option>
                    </select>
                    <button
                      onClick={() => doAction("send")}
                      disabled={busy}
                      className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
                    >
                      {busy ? "Sending…" : "Send reminder"}
                    </button>
                  </div>
                </div>
              )}
            </>
          )}
        </div>
      </div>
    </div>
  );
}