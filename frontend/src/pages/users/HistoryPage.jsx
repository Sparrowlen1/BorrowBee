// src/pages/users/HistoryPage.jsx
//
// Borrower's loan history — shows all past loans (repaid/declined) plus
// the current active loan (DISBURSED) for reference. PENDING and APPROVED
// loans live on /app/waiting and /app/payout, so they're excluded here.
//
// - REPAID   → green "Paid" badge + "Download receipt" button + receipt number
// - DISBURSED → yellow "Active" badge + "View" (goes to /app/loan)
// - DECLINED → red "Declined" badge + reason + "Apply again"
//
// Polls every 5s so a loan that just got confirmed by the admin appears
// without a manual refresh.

import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { toast } from "sonner";
import { K } from "../../utils/constants";
import { loanApi } from "../../api/loanApi";
import { apiFetch, apiFetchBlob } from "../../utils/api";

const fmtDate = (iso) => {
  if (!iso) return "—";
  const d = new Date(iso);
  return d.toLocaleDateString("en-GB", {
    day: "numeric", month: "short", year: "numeric",
  });
};

export default function HistoryPage() {
  const navigate = useNavigate();
  const [filter, setFilter]   = useState("all");   // 'all' | 'active' | 'repaid'
  const [loans, setLoans]     = useState([]);
  const [payments, setPayments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(null);

  // Fetch loans + payments; poll every 5s for new confirmations.
  useEffect(() => {
    let alive = true;

    async function load() {
      try {
        const [loanList, payList] = await Promise.all([
          loanApi.listLoans(),
          apiFetch("/api/payments").then((d) => d?.items || []).catch(() => []),
        ]);
        if (!alive) return;

        // History-eligible: REPAID + DECLINED + DISBURSED (active).
        // PENDING + APPROVED live on their own pages.
        const past = (loanList || []).filter((l) =>
          l.status === "REPAID" || l.status === "DECLINED" || l.status === "DISBURSED"
        );
        past.sort(
          (a, b) => new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime()
        );
        setLoans(past);
        setPayments(payList || []);
      } catch (e) {
        toast.error?.(e?.message) || console.warn(e);
      } finally {
        if (alive) setLoading(false);
      }
    }

    load();
    const t = setInterval(load, 5000);
    return () => { alive = false; clearInterval(t); };
  }, []);

  // ---- Derived stats from real data ----
  const repaidLoans = loans.filter((l) => l.status === "REPAID");
  const activeLoans = loans.filter((l) => l.status === "DISBURSED");
  const totalBorrowed = [...repaidLoans, ...activeLoans]
    .reduce((a, l) => a + Number(l.amount || 0), 0);
  const totalRepaid = repaidLoans
    .reduce((a, l) => a + Number(l.totalDue || 0), 0);
  const onTimeCount = repaidLoans.filter((l) => {
    if (!l.repaidAt || !l.dueDate) return true;
    return new Date(l.repaidAt) <= new Date(l.dueDate);
  }).length;
  const stats = {
    totalBorrowed,
    totalRepaid,
    onTime: `${onTimeCount} of ${repaidLoans.length}`,
  };

  // ---- Filter ----
  const filteredLoans = loans.filter((loan) => {
    if (filter === "all") return true;
    if (filter === "active") return loan.status === "DISBURSED";
    if (filter === "repaid") return loan.status === "REPAID";
    return true;
  });

  // ---- Download receipt (real PDF from backend) ----
  async function handleDownloadReceipt(loan) {
    const paymentId = loan?.receipt?.paymentId;
    if (!paymentId) {
      toast.error("Receipt not available for this loan yet.");
      return;
    }
    if (downloading === paymentId) return;
    setDownloading(paymentId);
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
      toast.success("Receipt downloaded.");
    } catch (e) {
      toast.error(e.message || "Could not download receipt");
    } finally {
      setDownloading(null);
    }
  }

  // ---- Download statement (full history, client-side print) ----
  const handleDownloadStatement = () => {
    const printWindow = window.open("", "_blank");
    if (!printWindow) {
      toast.error("Pop-up blocked. Allow pop-ups to download the statement.");
      return;
    }

    printWindow.document.write(`
      <html>
        <head>
          <title>BorrowBee Statement</title>
          <style>
            body { font-family: 'Helvetica Neue', Helvetica, Arial, sans-serif; padding: 40px; color: #333; }
            .header { display: flex; align-items: center; gap: 20px; border-bottom: 2px solid #004D40; padding-bottom: 20px; margin-bottom: 30px; }
            .logo { width: 60px; height: 60px; border-radius: 50%; }
            h1 { color: #004D40; margin: 0; font-size: 24px; }
            p.subtitle { margin: 5px 0 0 0; color: #666; font-size: 14px; }
            .meta { display: flex; justify-content: space-between; margin-bottom: 30px; font-size: 14px; }
            table { width: 100%; border-collapse: collapse; margin-top: 20px; font-size: 14px; }
            th { background-color: #f0fdf4; color: #004D40; text-align: left; padding: 12px; border-bottom: 1px solid #ddd; }
            td { padding: 12px; border-bottom: 1px solid #ddd; }
            .footer { margin-top: 50px; text-align: center; font-size: 12px; color: #999; border-top: 1px solid #eee; padding-top: 20px; }
            .status-active { color: #B45309; font-weight: bold; }
            .status-repaid { color: #047857; font-weight: bold; }
            .status-declined { color: #B91C1C; font-weight: bold; }
          </style>
        </head>
        <body>
          <div class="header">
            <img src="${window.location.origin}/logob.png" class="logo" alt="BorrowBee Logo" />
            <div>
              <h1>BorrowBee</h1>
              <p class="subtitle">Official Loan Statement</p>
            </div>
          </div>

          <div class="meta">
            <div>
              <strong>Borrower:</strong> ${loans[0]?.borrowerName || "—"}<br>
              <strong>ID:</strong> ${loans[0]?.idNumber || "—"}
            </div>
            <div style="text-align: right;">
              <strong>Date Generated:</strong> ${new Date().toLocaleDateString("en-GB")}<br>
              <strong>Statement ID:</strong> #BB-${Math.floor(Math.random() * 90000) + 10000}
            </div>
          </div>

          <table>
            <thead>
              <tr>
                <th>Date</th>
                <th>Amount</th>
                <th>Interest</th>
                <th>Total</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              ${loans.map((l) => {
                const statusLabel =
                  l.status === "REPAID" ? "Repaid"
                  : l.status === "DISBURSED" ? "Active"
                  : l.status === "DECLINED" ? "Declined"
                  : l.status;
                const cls =
                  l.status === "REPAID" ? "status-repaid"
                  : l.status === "DISBURSED" ? "status-active"
                  : "status-declined";
                return `
                  <tr>
                    <td>${fmtDate(l.createdAt)}</td>
                    <td>${K(l.amount)}</td>
                    <td>${K(l.interest)}</td>
                    <td>${K(l.totalDue)}</td>
                    <td class="${cls}">${statusLabel}</td>
                  </tr>
                `;
              }).join("")}
            </tbody>
          </table>

          <div class="footer">
            <p>Thank you for choosing BorrowBee.</p>
            <p>This is a system-generated document. No signature is required.</p>
          </div>
        </body>
      </html>
    `);

    printWindow.document.close();
    printWindow.focus();

    setTimeout(() => {
      printWindow.print();
      toast.success("Statement ready. Use your browser's print dialog to save as PDF.");
    }, 500);
  };

  // ---- Row action per status ----
  function renderAction(loan) {
    if (loan.status === "REPAID" && loan.receipt) {
      return (
        <button
          onClick={() => handleDownloadReceipt(loan)}
          disabled={downloading === loan.receipt.paymentId}
          className="text-[#00BFA5] font-bold underline underline-offset-4 hover:text-white transition-colors disabled:opacity-50"
        >
          {downloading === loan.receipt.paymentId ? "Downloading…" : "Receipt"}
        </button>
      );
    }
    if (loan.status === "DISBURSED") {
      return (
        <button
          onClick={() => navigate("/app/loan")}
          className="text-[#00BFA5] font-bold underline underline-offset-4 hover:text-white transition-colors"
        >
          View
        </button>
      );
    }
    if (loan.status === "DECLINED") {
      return (
        <button
          onClick={() => navigate("/app/apply")}
          className="text-[#FFB300] font-bold underline underline-offset-4 hover:text-white transition-colors"
        >
          Apply again
        </button>
      );
    }
    return null;
  }

  function statusBadge(loan) {
    if (loan.status === "DISBURSED") {
      return <span className="text-[12px] font-extrabold px-3 py-1 rounded-full bg-[#FFB300] text-[#004D40]">Active</span>;
    }
    if (loan.status === "REPAID") {
      return <span className="text-[12px] font-extrabold px-3 py-1 rounded-full bg-[#00BFA5]/20 text-[#00BFA5]">Repaid</span>;
    }
    if (loan.status === "DECLINED") {
      return <span className="text-[12px] font-extrabold px-3 py-1 rounded-full bg-[#FCA5A5]/20 text-[#FCA5A5]">Declined</span>;
    }
    return null;
  }

  return (
    <div className="flex flex-col gap-5 mt-2 w-full max-w-[1100px]">

      {/* Stats Row */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div className="bg-[#111A17] border border-white/5 rounded-[20px] p-6 flex flex-col gap-2">
          <span className="text-[15px] text-[#A9C4BE] font-semibold">Total borrowed</span>
          <div className="text-[36px] font-extrabold text-white leading-none">{K(stats.totalBorrowed)}</div>
        </div>

        <div className="bg-[#111A17] border border-white/5 rounded-[20px] p-6 flex flex-col gap-2">
          <span className="text-[15px] text-[#A9C4BE] font-semibold">Total repaid</span>
          <div className="text-[36px] font-extrabold text-white leading-none">{K(stats.totalRepaid)}</div>
        </div>

        <div className="bg-[#111A17] border border-white/5 rounded-[20px] p-6 flex flex-col gap-2">
          <span className="text-[15px] text-[#A9C4BE] font-semibold">On-time repayments</span>
          <div className="text-[36px] font-extrabold text-white leading-none">{stats.onTime}</div>
        </div>
      </div>

      {/* Loans Table Section */}
      <div className="bg-[#111A17] border border-white/5 rounded-[20px] p-6 flex flex-col gap-6">

        {/* Table Header & Filters */}
        <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
          <h2 className="text-[20px] font-extrabold text-white">Loans</h2>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              onClick={() => setFilter("all")}
              className={`h-[38px] px-5 rounded-full font-extrabold text-sm transition-colors ${
                filter === "all" ? "bg-[#00BFA5] text-[#004D40]" : "border border-white/10 text-white hover:bg-white/5"
              }`}
            >
              All
            </button>
            <button
              onClick={() => setFilter("active")}
              className={`h-[38px] px-5 rounded-full font-extrabold text-sm transition-colors ${
                filter === "active" ? "bg-[#00BFA5] text-[#004D40]" : "border border-white/10 text-white hover:bg-white/5"
              }`}
            >
              Active
            </button>
            <button
              onClick={() => setFilter("repaid")}
              className={`h-[38px] px-5 rounded-full font-extrabold text-sm transition-colors ${
                filter === "repaid" ? "bg-[#00BFA5] text-[#004D40]" : "border border-white/10 text-white hover:bg-white/5"
              }`}
            >
              Repaid
            </button>
            <button
              onClick={handleDownloadStatement}
              disabled={loans.length === 0}
              className="h-[38px] px-5 rounded-full border border-white/10 text-white font-semibold text-sm hover:bg-white/5 transition-colors ml-2 disabled:opacity-50"
            >
              Download statement
            </button>
          </div>
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className="w-full text-left min-w-[700px]">
            <thead>
              <tr className="border-b border-white/10 text-[#A9C4BE] text-[13px] font-semibold">
                <th className="pb-3 px-2 font-medium">Date</th>
                <th className="pb-3 px-2 font-medium">Amount</th>
                <th className="pb-3 px-2 font-medium">Interest</th>
                <th className="pb-3 px-2 font-medium">Total</th>
                <th className="pb-3 px-2 font-medium">Status</th>
                <th className="pb-3 px-2 font-medium"></th>
              </tr>
            </thead>
            <tbody className="text-[15px]">
              {loading ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-[#A9C4BE]">
                    Loading…
                  </td>
                </tr>
              ) : filteredLoans.length === 0 ? (
                <tr>
                  <td colSpan="6" className="py-8 text-center text-[#A9C4BE]">
                    No loans found for this filter.
                  </td>
                </tr>
              ) : (
                filteredLoans.map((loan) => (
                  <tr key={loan.id} className="border-b border-white/5 last:border-0">
                    <td className="py-4 px-2 text-white font-medium">{fmtDate(loan.createdAt)}</td>
                    <td className="py-4 px-2 text-white">{K(loan.amount)}</td>
                    <td className="py-4 px-2 text-white">{K(loan.interest)}</td>
                    <td className="py-4 px-2 text-white">{K(loan.totalDue)}</td>
                    <td className="py-4 px-2">{statusBadge(loan)}</td>
                    <td className="py-4 px-2 text-right">{renderAction(loan)}</td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Receipt line per repaid loan (compact — shows the number) */}
        {repaidLoans.filter((l) => l.receipt).length > 0 && (
          <p className="text-[12px] text-[#A9C4BE] m-0">
            Receipt numbers are printed on each downloadable PDF.
          </p>
        )}
      </div>

      {/* Payments Section — real payments from /api/payments */}
      <div className="bg-[#111A17] border border-white/5 rounded-[20px] p-6 md:p-8 flex flex-col gap-4 mb-10">
        <h2 className="text-[20px] font-extrabold text-white mb-2">Payments</h2>

        {payments.length === 0 ? (
          <p className="text-[14px] text-[#A9C4BE] m-0">No payments yet.</p>
        ) : (
          <div className="flex flex-col gap-4">
            {payments.map((p) => (
              <div key={p.id} className="flex gap-3 items-start">
                <div
                  className={`flex-none w-3.5 h-4 mt-1 ${
                    p.status === "received" ? "bg-[#00BFA5]" :
                    p.status === "confirm" ? "bg-[#FFB300]" :
                    "bg-[#FCA5A5]"
                  }`}
                  style={{ clipPath: "polygon(50% 0, 100% 25%, 100% 75%, 50% 100%, 0 75%, 0 25%)" }}
                />
                <div className="flex-1 min-w-0">
                  <b className="block font-bold text-white text-[16px]">
                    {K(p.amount)} · {p.status === "received" ? "received" : p.status === "confirm" ? "under review" : p.status}
                  </b>
                  <span className="text-[14px] text-[#A9C4BE]">
                    {p.method || "—"}
                    {p.code && p.code !== "-" ? ` · ${p.code}` : ""}
                    {p.submittedAt ? ` · ${fmtDate(p.submittedAt)}` : ""}
                  </span>
                </div>
                {p.status === "received" && (
                  <button
                    onClick={() => handleDownloadReceipt({ receipt: { paymentId: p.id } })}
                    disabled={downloading === p.id}
                    className="text-[#00BFA5] font-bold underline underline-offset-4 hover:text-white transition-colors text-[13px] disabled:opacity-50"
                  >
                    {downloading === p.id ? "Downloading…" : "Receipt"}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}