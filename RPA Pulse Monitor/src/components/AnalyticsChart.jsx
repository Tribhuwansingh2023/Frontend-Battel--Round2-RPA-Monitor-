import { useMemo } from "react";

export default function AnalyticsChart({ engine }) {
  const data = useMemo(() => {
    const buckets = new Map();
    for (const row of engine.rows.values()) {
      const k = row.project_status || "Unknown";
      const b = buckets.get(k) || { count: 0, savings: 0 };
      b.count += 1;
      b.savings += row._savings || 0;
      buckets.set(k, b);
    }
    return Array.from(buckets.entries()).sort((a, b) => b[1].count - a[1].count);
  }, [engine.kpi.totalProcessed]);

  const max = Math.max(1, ...data.map(([, b]) => b.count));

  const colors = {
    Active: "var(--c-green)",
    Running: "var(--c-green)",
    Failed: "var(--c-red)",
    Planned: "var(--c-amber)",
    Pending: "var(--c-amber)",
    Completed: "var(--c-cyan)",
  };

  return (
    <div className="panel analytics">
      <div className="panel-title">Status Distribution</div>
      <div className="bars">
        {data.map(([k, b]) => (
          <div key={k} className="bar-row">
            <div className="bar-label">{k}</div>
            <div className="bar-track">
              <div
                className="bar-fill"
                style={{
                  width: (b.count / max) * 100 + "%",
                  background: colors[k] || "var(--c-purple)",
                }}
              />
            </div>
            <div className="bar-val">{b.count.toLocaleString()}</div>
            <div className="bar-val muted">
              ${Math.round(b.savings).toLocaleString()}
            </div>
          </div>
        ))}
        {data.length === 0 && <div className="muted">awaiting stream…</div>}
      </div>
    </div>
  );
}
