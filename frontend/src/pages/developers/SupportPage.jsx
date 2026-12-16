// SupportPage — /admin/support
//
// Inbox of borrower messages. Filter tabs, threaded view, quick replies,
// and mark-resolved / reopen actions.
//
// Backend endpoints (fall back to SAMPLE on 404):
//   GET  /api/admin/support
//   POST /api/admin/support/:id/reply    { text }
//   POST /api/admin/support/:id/resolve
//   POST /api/admin/support/:id/reopen

import { useEffect, useState } from "react";
import { useToast } from "../../context/ToastContext";
import { adminGet, adminPost, refreshAdminCounts } from "../../api/adminApi";

const SAMPLE = [
  {
    id: "t1", name: "Amina Wanjiru", subject: "A payment I made",
    status: "open", unread: true,
    ctx: "Loan KES 5,750 · due 18 Nov 2026",
    m: [["u", "I paid by M-Pesa but my loan still shows as due. The code is SJK4X9ABCD.", "5 min ago"]],
  },
  {
    id: "t2", name: "Peter Langat", subject: "Agreement upload",
    status: "open", unread: true,
    ctx: "Request KES 3,000 · waiting for agreement",
    m: [["u", "The signed form will not upload. It says wrong file.", "32 min ago"]],
  },
  {
    id: "t3", name: "Faith Wanjiku", subject: "Limit increase",
    status: "resolved", unread: false,
    ctx: "Repaid on time · limit KES 7,500",
    m: [
      ["u", "Can my limit go up?", "Yesterday"],
      ["a", "Yes, we raised it to KES 7,500. Thank you for repaying on time.", "Yesterday"],
    ],
  },
];

const QUICK = [
  "We have received your payment. Thank you.",
  "Please upload a clear copy of your signed agreement as a PDF.",
  "We are checking your payment and will update you shortly.",
];

const TABS = [
  ["all",      "All"],
  ["unread",   "Unread"],
  ["open",     "Open"],
  ["resolved", "Resolved"],
];

export default function SupportPage() {
  const toast = useToast();

  const [items,   setItems]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [cur,     setCur]     = useState(null);
  const [flt,     setFlt]     = useState("all");
  const [reply,   setReply]   = useState("");
  const [busy,    setBusy]    = useState(false);

  useEffect(() => {
    (async () => {
      setItems(await adminGet("/api/admin/support", SAMPLE));
      setLoading(false);
    })();
  }, []);

  const matches = (t) =>
    flt === "all" ? true
    : flt === "unread" ? !!t.unread
    : t.status === flt;

  const filtered = items.filter(matches);
  const curItem  = items.find((x) => x.id === cur);

  const countFor = (k) =>
    k === "all"      ? items.length
    : k === "unread" ? items.filter((t) => t.unread).length
    : items.filter((t) => t.status === k).length;

  function open(id) {
    const t = items.find((x) => x.id === id);
    if (t && t.unread) {
      setItems((list) =>
        list.map((x) => (x.id === id ? { ...x, unread: false } : x))
      );
      refreshAdminCounts();     // unread badge on sidebar decreases
    }
    setCur(id);
    setReply("");
  }

  async function sendReply() {
    if (!curItem || busy) return;
    const v = reply.trim();
    if (!v) return toast("Write a reply first.");

    setBusy(true);
    const ok = await adminPost(
      `/api/admin/support/${curItem.id}/reply`,
      { text: v },
      toast
    );
    setBusy(false);
    if (!ok) return;

    setItems((list) =>
      list.map((x) =>
        x.id === curItem.id ? { ...x, m: [...x.m, ["a", v, "Just now"]] } : x
      )
    );
    setReply("");
    toast("Reply sent. The borrower sees it on their Support page.");
  }

  async function toggleResolve() {
    if (!curItem || busy) return;
    const action = curItem.status === "open" ? "resolve" : "reopen";
    const nextStatus = action === "resolve" ? "resolved" : "open";

    setBusy(true);
    const ok = await adminPost(
      `/api/admin/support/${curItem.id}/${action}`,
      {},
      toast
    );
    setBusy(false);
    if (!ok) return;

    setItems((list) =>
      list.map((x) =>
        x.id === curItem.id ? { ...x, status: nextStatus } : x
      )
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[26px] font-extrabold">Support</h2>
        <p className="text-[#9DB5AE] text-sm mt-1.5">
          Read and reply to borrower messages. New messages appear here when a
          borrower writes on the Support page.
        </p>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 bg-[#0F1E1C] border border-white/10 rounded-2xl p-2 overflow-x-auto">
        {TABS.map(([k, label]) => (
          <button
            key={k}
            onClick={() => { setFlt(k); setCur(null); }}
            className={`flex-1 min-w-[110px] min-h-[54px] rounded-xl font-bold text-[15px] px-3.5 ${
              flt === k
                ? "bg-[#00BFA5] text-[#0F172A] font-extrabold"
                : "text-[#9DB5AE] hover:text-white"
            }`}
          >
            {label} ({countFor(k)})
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-[minmax(300px,420px)_1fr] gap-5 items-start">
        {/* Left: list */}
        <div className="flex flex-col gap-2.5">
          {loading ? (
            <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-8 text-center text-[#9DB5AE]">
              Loading…
            </div>
          ) : filtered.length === 0 ? (
            <div className="bg-[#0F1E1C] border border-white/10 rounded-2xl p-8 text-center text-[#9DB5AE]">
              No conversations match this filter.
            </div>
          ) : (
            filtered.map((t) => {
              const last = t.m[t.m.length - 1];
              return (
                <button
                  key={t.id}
                  onClick={() => open(t.id)}
                  className={`flex flex-col gap-1.5 text-left w-full bg-[#0F1E1C] border rounded-2xl px-4 py-3.5 transition-colors ${
                    cur === t.id
                      ? "border-[#00BFA5] bg-[#0E2A26]"
                      : "border-white/10 hover:border-[#00BFA5]/50"
                  }`}
                >
                  <div className="flex justify-between gap-2 items-center">
                    <b className="text-[15px]">
                      {t.unread && <span className="text-[#FFB300]">● </span>}
                      {t.name}
                    </b>
                    <span
                      className={`text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${
                        t.status === "open"
                          ? "bg-[#FFB300] text-[#0F172A]"
                          : "bg-[#00BFA5]/20 text-[#7FF0DC]"
                      }`}
                    >
                      {t.status === "open" ? "Open" : "Resolved"}
                    </span>
                  </div>
                  <span className="text-[#9DB5AE] text-xs">{t.subject}</span>
                  <span className="text-[#9DB5AE] text-xs opacity-80">
                    {last[1].slice(0, 70)}
                    {last[1].length > 70 ? "…" : ""}
                  </span>
                </button>
              );
            })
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
                <path d="M4 5h16v11H9l-5 4z" />
              </svg>
              <p className="text-sm">Select a conversation to read it.</p>
            </>
          ) : (
            <>
              <div className="flex justify-between gap-3 items-start">
                <div>
                  <h2 className="text-[22px] font-extrabold">{curItem.name}</h2>
                  <p className="text-[#9DB5AE] text-xs mt-1">
                    {curItem.subject} · {curItem.ctx}
                  </p>
                </div>
                <button
                  onClick={toggleResolve}
                  disabled={busy}
                  className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-4 text-sm disabled:opacity-60"
                >
                  {curItem.status === "open" ? "Mark resolved" : "Reopen"}
                </button>
              </div>

              {/* Messages */}
              <div className="flex flex-col gap-2.5">
                {curItem.m.map((msg, i) => (
                  <div
                    key={i}
                    className={`max-w-[82%] px-4 py-2.5 rounded-2xl text-sm leading-relaxed ${
                      msg[0] === "u"
                        ? "bg-white/10 self-start"
                        : "bg-[#00BFA5] text-[#0F172A] self-end"
                    }`}
                  >
                    {msg[1]}
                    <small className="block opacity-70 text-[11px] mt-1">
                      {msg[2]}
                    </small>
                  </div>
                ))}
              </div>

              {/* Quick replies */}
              <div className="flex gap-2 flex-wrap">
                {QUICK.map((q, i) => (
                  <button
                    key={i}
                    onClick={() => setReply(q)}
                    className="border border-white/10 rounded-full px-3.5 min-h-9 text-xs text-white hover:bg-white/5"
                  >
                    {q.slice(0, 34)}…
                  </button>
                ))}
              </div>

              {/* Reply box */}
              <div>
                <label className="block text-sm font-semibold mb-1.5">Your reply</label>
                <textarea
                  value={reply}
                  onChange={(e) => setReply(e.target.value)}
                  className="w-full rounded-xl border border-white/35 bg-white/5 text-white px-3.5 py-3 text-sm min-h-[100px]"
                />
              </div>

              <div className="flex gap-2.5">
                <button
                  onClick={sendReply}
                  disabled={busy}
                  className="min-h-11 rounded-xl bg-[#FFB300] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
                >
                  {busy ? "Sending…" : "Send reply"}
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}