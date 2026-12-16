// src/components/GrowthChart.jsx
//
// Admin dashboard chart — pulls per-month disbursements and collections
// from /api/admin/chart. Falls back to a "no data" state when there are
// no loans or payments yet.

import { useEffect, useState } from "react";
import { adminGet } from "../api/adminApi";

export default function GrowthChart() {
  const [data, setData] = useState({ months: [], disbursed: [], collected: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    adminGet("/api/admin/chart", { months: [], disbursed: [], collected: [] })
      .then((d) => {
        setData({
          months:    d?.months    || [],
          disbursed: d?.disbursed || [],
          collected: d?.collected || [],
        });
      })
      .finally(() => setLoading(false));
  }, []);

  const hasAny = (arr) => (arr || []).some((v) => Number(v) > 0);
  const hasData = hasAny(data.disbursed) || hasAny(data.collected);

  if (loading) {
    return (
      <div className="bg-white/[0.07] border border-white/15 rounded-xl p-4">
        <h2 className="text-lg font-extrabold text-brand-secondary mb-3">Growth tracker</h2>
        <p className="text-sm text-white/60">Loading chart data…</p>
      </div>
    );
  }

  if (!hasData) {
    return (
      <div className="bg-white/[0.07] border border-white/15 rounded-xl p-4">
        <h2 className="text-lg font-extrabold text-brand-secondary mb-3">Growth tracker</h2>
        <div className="h-[160px] flex flex-col items-center justify-center text-center">
          <p className="text-sm text-white/60 m-0">
            No data yet.
          </p>
          <p className="text-xs text-white/40 m-0 mt-1">
            Disbursements and collections will appear here once loans are issued and repaid.
          </p>
        </div>
      </div>
    );
  }

  const mx = Math.max(
    1,
    ...data.disbursed.map(Number),
    ...data.collected.map(Number),
  );

  return (
    <div className="bg-white/[0.07] border border-white/15 rounded-xl p-4">
      <h2 className="text-lg font-extrabold text-brand-secondary mb-3">Growth tracker</h2>
      <div className="flex items-end gap-3 h-[160px]">
        {data.months.map((m, i) => {
          const disb = Number(data.disbursed[i] || 0);
          const coll = Number(data.collected[i] || 0);
          return (
            <div key={`${m}-${i}`} className="flex-1 flex flex-col items-center gap-1">
              <div className="flex items-end gap-1 h-[140px]">
                <i
                  className="w-3 bg-brand-primary rounded-t"
                  style={{ height: `${(disb / mx) * 140}px` }}
                  title={`Disbursed: KES ${disb.toLocaleString("en-KE")}`}
                />
                <i
                  className="w-3 bg-brand-secondary rounded-t"
                  style={{ height: `${(coll / mx) * 140}px` }}
                  title={`Collected: KES ${coll.toLocaleString("en-KE")}`}
                />
              </div>
              <span className="text-xs text-white/60">{m}</span>
            </div>
          );
        })}
      </div>
      <div className="flex gap-4 mt-3 text-xs text-white/60">
        <span>
          <i className="inline-block w-3 h-3 rounded bg-brand-primary mr-1 align-middle" />
          Disbursed
        </span>
        <span>
          <i className="inline-block w-3 h-3 rounded bg-brand-secondary mr-1 align-middle" />
          Collected
        </span>
      </div>
    </div>
  );
}