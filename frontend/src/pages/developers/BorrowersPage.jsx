// BorrowersPage — /admin/borrowers
//
// Searchable, filterable list of everyone who has registered or applied.
// Detail panel shows aggregate loan history, lets you change the loan limit
// and block/unblock the borrower.
//
// Backend endpoints (fall back to SAMPLE on 404):
//   GET  /api/admin/borrowers
//   POST /api/admin/borrowers/:id/limit   { limit }
//   POST /api/admin/borrowers/:id/block
//   POST /api/admin/borrowers/:id/unblock

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useToast } from "../../context/ToastContext";
import { adminGet, adminPost } from "../../api/adminApi";
import { K } from "../../utils/constants";

const SAMPLE = [
  {
    id: "b1", name: "Amina Wanjiru", nid: "12345678", phone: "0712 345 678",
    joined: "12 Aug 2026", status: "active", limit: 5000, level: "Trusted",
    loans: [
      { d: "19 Oct 2026", a: 5000, s: "Active",         t: 5750 },
      { d: "12 Aug 2026", a: 3000, s: "Repaid on time", t: 3450 },
    ],
    guarantor: "Paul Mwangi · 0722 345 111", overdue: false,
  },
  {
    id: "b2", name: "Brian Otieno", nid: "23456789", phone: "0723 456 789",
    joined: "3 Jun 2026", status: "active", limit: 10000, level: "Gold",
    loans: [{ d: "20 Oct 2026", a: 5000, s: "Repaid on time", t: 5750 }],
    guarantor: "Linet Otieno · 0701 222 333", overdue: false,
  },
  {
    id: "b3", name: "Grace Mwangi", nid: "24681357", phone: "0734 567 890",
    joined: "30 Oct 2026", status: "active", limit: 5000, level: "New",
    loans: [], guarantor: "Paul Mwangi · 0722 345 410", overdue: false,
  },
  {
    id: "b4", name: "John Kamau", nid: "13572468", phone: "0745 678 901",
    joined: "2 Sep 2026", status: "blocked", limit: 5000, level: "New",
    loans: [{ d: "28 Sep 2026", a: 5000, s: "Overdue", t: 5750 }],
    guarantor: "Mary Kamau · 0711 909 808", overdue: true,
  },
  {
    id: "b5", name: "Faith Wanjiku", nid: "35792468", phone: "0756 789 012",
    joined: "9 Jul 2026", status: "active", limit: 7500, level: "Trusted",
    loans: [{ d: "17 Oct 2026", a: 3000, s: "Repaid on time", t: 3450 }],
    guarantor: "Anne Wanjiku · 0799 111 222", overdue: false,
  },
];

const TABS = [
  ["all",     "All"],
  ["active",  "Active"],
  ["loan",    "With a loan"],
  ["overdue", "Overdue"],
  ["blocked", "Blocked"],
];

export default function BorrowersPage() {
  const toast = useToast();
  const navigate = useNavigate();

  const [items,   setItems]   = useState([]);
  const [loading, setLoading] = useState(true);
  const [cur,     setCur]     = useState(null);
  const [flt,     setFlt]     = useState("all");
  const [q,       setQ]       = useState("");
  const [busy,    setBusy]    = useState(false);
  const [limitDraft, setLimitDraft] = useState(5000);

  useEffect(() => {
    (async () => {
      setItems(await adminGet("/api/admin/borrowers", SAMPLE));
      setLoading(false);
    })();
  }, []);

  const curItem = items.find((x) => x.id === cur);

  // Sync the "Loan limit" dropdown whenever a different borrower is selected.
  useEffect(() => {
    if (curItem) setLimitDraft(curItem.limit);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cur]);

  const hasLoan = (b) => b.loans.some((l) => l.s === "Active" || l.s === "Overdue");

  // Pure predicate — takes the filter key as an argument so it NEVER calls
  // setState and can be used safely during render.
  const matches = (b, filterKey) => {
    const qq = q.trim().toLowerCase();
    if (qq && !(b.name + b.nid + b.phone).toLowerCase().includes(qq)) return false;
    if (filterKey === "all")     return true;
    if (filterKey === "active")  return b.status === "active";
    if (filterKey === "loan")    return hasLoan(b);
    if (filterKey === "overdue") return b.overdue;
    if (filterKey === "blocked") return b.status === "blocked";
    return true;
  };

  // Pure count — no setState. Safe to call during render.
  const countFor = (f) => items.filter((b) => matches(b, f)).length;

  const filtered = items.filter((b) => matches(b, flt));

  const totalBorrowed = (b) => b.loans.reduce((a, l) => a + l.a, 0);
  const totalRepaid   = (b) =>
    b.loans.filter((l) => /Repaid/.test(l.s)).reduce((a, l) => a + l.t, 0);

  async function saveLimit() {
    if (!curItem || busy) return;
    const next = Number(limitDraft);
    setBusy(true);
    const ok = await adminPost(
      `/api/admin/borrowers/${curItem.id}/limit`,
      { limit: next },
      toast
    );
    setBusy(false);
    if (!ok) return;
    setItems((list) =>
      list.map((x) => (x.id === curItem.id ? { ...x, limit: next } : x))
    );
    toast(`${curItem.name} limit set to ${K(next)}.`);
  }

  async function toggleBlock() {
    if (!curItem || busy) return;
    const to = curItem.status === "blocked" ? "active" : "blocked";
    const action = to === "blocked" ? "block" : "unblock";
    setBusy(true);
    const ok = await adminPost(
      `/api/admin/borrowers/${curItem.id}/${action}`,
      {},
      toast
    );
    setBusy(false);
    if (!ok) return;
    setItems((list) =>
      list.map((x) => (x.id === curItem.id ? { ...x, status: to } : x))
    );
    toast(`${curItem.name} is now ${to}.`);
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <h2 className="text-[26px] font-extrabold">Borrowers</h2>
        <p className="text-[#9DB5AE] text-sm mt-1.5">
          Everyone who registered or applied. Profiles, loans and payments come
          from the borrower pages.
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

      {/* Search */}
      <div>
        <label className="block text-[#9DB5AE] text-sm mb-1.5">Search</label>
        <input
          value={q}
          onChange={(e) => { setQ(e.target.value); setCur(null); }}
          placeholder="Search by name, ID number or phone"
          className="w-full max-w-[520px] h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm placeholder:text-[#8DA9A3]"
        />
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
              No borrowers match this filter.
            </div>
          ) : (
            filtered.map((b) => (
              <button
                key={b.id}
                onClick={() => setCur(b.id)}
                className={`flex flex-col gap-1.5 text-left w-full bg-[#0F1E1C] border rounded-2xl px-4 py-3.5 transition-colors ${
                  cur === b.id
                    ? "border-[#00BFA5] bg-[#0E2A26]"
                    : "border-white/10 hover:border-[#00BFA5]/50"
                }`}
              >
                <div className="flex justify-between gap-2 items-center">
                  <b className="text-[15px]">
                    {b.name}
                    {b.isNew && (
                      <span className="ml-1.5 text-xs font-extrabold px-2 py-0.5 rounded-full bg-[#FFB300] text-[#0F172A]">
                        New
                      </span>
                    )}
                  </b>
                  <span
                    className={`text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${
                      b.status === "blocked"
                        ? "bg-[#FCA5A5] text-[#450A0A]"
                        : "bg-[#00BFA5]/20 text-[#7FF0DC]"
                    }`}
                  >
                    {b.status === "blocked" ? "Blocked" : b.level}
                  </span>
                </div>
                <div className="flex justify-between gap-2 items-center">
                  <span className="text-[#9DB5AE] text-xs">ID {b.nid} · {b.phone}</span>
                  <span className="text-[#9DB5AE] text-xs">Limit {K(b.limit)}</span>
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
                <circle cx="9" cy="8" r="3.5" />
                <path d="M2.5 20c0-3.6 2.9-6 6.5-6s6.5 2.4 6.5 6M16 4.6a3.5 3.5 0 0 1 0 6.8M18 14.3c2.2.6 3.5 2.4 3.5 5.7" />
              </svg>
              <p className="text-sm">Select a borrower to see their profile.</p>
            </>
          ) : (
            <>
              <div className="flex justify-between gap-3 items-start">
                <div>
                  <h2 className="text-[22px] font-extrabold">{curItem.name}</h2>
                  <p className="text-[#9DB5AE] text-xs mt-1">
                    Joined {curItem.joined} · from the Register page
                  </p>
                </div>
                <span
                  className={`text-xs font-extrabold px-2.5 py-1 rounded-full whitespace-nowrap ${
                    curItem.status === "blocked"
                      ? "bg-[#FCA5A5] text-[#450A0A]"
                      : "bg-[#00BFA5]/20 text-[#7FF0DC]"
                  }`}
                >
                  {curItem.status === "blocked" ? "Blocked" : curItem.level}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-3.5">
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">ID number</span>
                  <b className="text-sm">{curItem.nid}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Phone</span>
                  <b className="text-sm">{curItem.phone}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Total borrowed</span>
                  <b className="text-sm">{K(totalBorrowed(curItem))}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Total repaid</span>
                  <b className="text-sm">{K(totalRepaid(curItem))}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Latest guarantor</span>
                  <b className="text-sm">{curItem.guarantor}</b>
                </div>
                <div>
                  <span className="text-[#9DB5AE] text-xs font-semibold block">Loans taken</span>
                  <b className="text-sm">{curItem.loans.length}</b>
                </div>
              </div>

              {curItem.req && (
                <div className="bg-[#FFB300]/10 border border-[#FFB300]/40 rounded-xl px-3.5 py-3 text-sm">
                  <b>New request:</b> {K(curItem.req.a)}, agreement {curItem.req.no}.
                </div>
              )}

              <div>
                <h3 className="text-[15px] font-bold mb-2">Loans (from the History page)</h3>
                {curItem.loans.length ? (
                  <table className="w-full border-collapse text-sm">
                    <thead>
                      <tr>
                        <th className="text-left text-[#9DB5AE] text-xs font-semibold py-1.5 px-1">Date</th>
                        <th className="text-left text-[#9DB5AE] text-xs font-semibold py-1.5 px-1">Amount</th>
                        <th className="text-left text-[#9DB5AE] text-xs font-semibold py-1.5 px-1">Total</th>
                        <th className="text-left text-[#9DB5AE] text-xs font-semibold py-1.5 px-1">Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {curItem.loans.map((l, i) => (
                        <tr key={i} className="border-t border-white/10">
                          <td className="py-2 px-1">{l.d}</td>
                          <td className="py-2 px-1">{K(l.a)}</td>
                          <td className="py-2 px-1">{K(l.t)}</td>
                          <td className="py-2 px-1">
                            <span
                              className={`text-xs font-extrabold px-2 py-0.5 rounded-full ${
                                l.s === "Overdue"
                                  ? "bg-[#FCA5A5] text-[#450A0A]"
                                  : l.s === "Active"
                                  ? "bg-[#FFB300] text-[#0F172A]"
                                  : "bg-[#00BFA5]/20 text-[#7FF0DC]"
                              }`}
                            >
                              {l.s}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <p className="text-[#9DB5AE] text-sm">No loans yet.</p>
                )}
              </div>

              <div>
                <label className="block text-sm font-semibold mb-1.5">Loan limit</label>
                <select
                  value={limitDraft}
                  onChange={(e) => setLimitDraft(Number(e.target.value))}
                  className="max-w-[240px] w-full h-11 rounded-xl border border-white/35 bg-white/5 text-white px-3.5 text-sm"
                >
                  {[5000, 7500, 10000, 15000].map((v) => (
                    <option key={v} value={v} className="text-black">{K(v)}</option>
                  ))}
                </select>
              </div>

              <div className="flex gap-2.5 flex-wrap">
                <button
                  onClick={saveLimit}
                  disabled={busy}
                  className="min-h-11 rounded-xl bg-[#00BFA5] text-[#0F172A] font-extrabold px-5 disabled:opacity-60"
                >
                  {busy ? "Saving…" : "Save limit"}
                </button>
                <button
                  onClick={toggleBlock}
                  disabled={busy}
                  className={`min-h-11 rounded-xl border-2 font-extrabold px-5 disabled:opacity-60 ${
                    curItem.status === "blocked"
                      ? "border-[#00BFA5] text-white"
                      : "border-[#FCA5A5] text-[#FCA5A5]"
                  }`}
                >
                  {curItem.status === "blocked" ? "Unblock borrower" : "Block borrower"}
                </button>
                <button
                  onClick={() => navigate("/admin/support")}
                  className="min-h-11 rounded-xl border-2 border-[#00BFA5] text-white font-extrabold px-5"
                >
                  Message
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}