import { memo, useEffect, useMemo, useRef, useState } from "react";
import Chart from "chart.js/auto";

// Snapshot analytics overlay. Computed ONCE from the engine's frozen pool
// at the moment of pause; never updates while open. Memoized on
// (snapshotId, onClose) so the parent's 200ms tick cannot re-render it.

Chart.defaults.color = "#7a9bbf";
Chart.defaults.borderColor = "#1e2d42";
Chart.defaults.backgroundColor = "transparent";
Chart.defaults.font.family = "'JetBrains Mono', monospace";
Chart.defaults.font.size = 11;

const STATUS_COLORS = {
  Active: "#00ff88",
  Completed: "#00d4ff",
  Planned: "#ffb800",
  Failed: "#ff3366",
};
const STATUS_RGBA = {
  Active: "rgba(0,255,136,0.55)",
  Completed: "rgba(0,212,255,0.55)",
  Planned: "rgba(255,184,0,0.55)",
  Failed: "rgba(255,51,102,0.55)",
};

function fmtAxis(v) {
  const n = Number(v);
  if (!Number.isFinite(n)) return "";
  const a = Math.abs(n);
  if (a >= 1e9) return "$" + (n / 1e9).toFixed(1) + "B";
  if (a >= 1e6) return "$" + (n / 1e6).toFixed(1) + "M";
  if (a >= 1e3) return "$" + (n / 1e3).toFixed(0) + "K";
  return "$" + n.toFixed(0);
}

function computeSnapshot(engine) {
  const rows = [];
  engine.rows.forEach((r) => rows.push(r));

  const statusCounts = {};
  const industryRoi = new Map(); // industry -> { sum, n }
  const scatter = { Active: [], Completed: [], Planned: [], Failed: [], Other: [] };
  const typeCounts = new Map();

  for (let i = 0; i < rows.length; i++) {
    const r = rows[i];
    const s = r.project_status || "Other";
    statusCounts[s] = (statusCounts[s] || 0) + 1;

    const ind = r.industry || "—";
    const roi = Number(r.roi_percent);
    if (Number.isFinite(roi)) {
      const cur = industryRoi.get(ind) || { sum: 0, n: 0 };
      cur.sum += roi; cur.n += 1;
      industryRoi.set(ind, cur);
    }

    const b = Number(r.budget_usd), sv = Number(r.annual_savings_usd);
    if (Number.isFinite(b) && Number.isFinite(sv) && b > 0) {
      (scatter[s] || scatter.Other).push({ x: b, y: sv });
    }

    const t = r.automation_type || "—";
    typeCounts.set(t, (typeCounts.get(t) || 0) + 1);
  }

  const industries = Array.from(industryRoi.entries())
    .map(([k, v]) => ({ k, avg: v.sum / v.n }))
    .sort((a, b) => b.avg - a.avg)
    .slice(0, 10);

  const types = Array.from(typeCounts.entries())
    .sort((a, b) => b[1] - a[1])
    .slice(0, 12);

  return {
    total: rows.length,
    statusCounts,
    industries,
    scatter,
    types,
  };
}

function useChart(canvasRef, configFactory, deps) {
  const chartRef = useRef(null);
  useEffect(() => {
    if (!canvasRef.current) return;
    const cfg = configFactory();
    if (!cfg) return;
    chartRef.current = new Chart(canvasRef.current, cfg);
    return () => {
      try { chartRef.current?.destroy(); } catch {}
      chartRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, deps);
}

function AnalyticsOverlayImpl({ engine, snapshotTick, onClose }) {
  const [ready, setReady] = useState(false);
  const snap = useMemo(() => computeSnapshot(engine), [engine, snapshotTick]);
  const snapshotTime = useMemo(() => new Date().toLocaleString(), [snapshotTick]);

  useEffect(() => {
    const id = setTimeout(() => setReady(true), 100);
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => { clearTimeout(id); window.removeEventListener("keydown", onKey); };
  }, [onClose]);

  const c1 = useRef(null), c2 = useRef(null), c3 = useRef(null), c4 = useRef(null);

  // Chart 1 — Status doughnut
  useChart(c1, () => {
    if (!ready) return null;
    const labels = Object.keys(snap.statusCounts);
    const data = labels.map((k) => snap.statusCounts[k]);
    const colors = labels.map((k) => STATUS_COLORS[k] || "#7a9bbf");
    const centerText = {
      id: "centerText",
      afterDraw(chart) {
        const { ctx, chartArea } = chart;
        if (!chartArea) return;
        const cx = (chartArea.left + chartArea.right) / 2;
        const cy = (chartArea.top + chartArea.bottom) / 2;
        ctx.save();
        ctx.fillStyle = "#e2eaf5";
        ctx.font = "600 22px 'JetBrains Mono', monospace";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(snap.total.toLocaleString(), cx, cy - 6);
        ctx.fillStyle = "#7a9bbf";
        ctx.font = "10px 'JetBrains Mono', monospace";
        ctx.fillText("ROWS", cx, cy + 14);
        ctx.restore();
      },
    };
    return {
      type: "doughnut",
      data: { labels, datasets: [{ data, backgroundColor: colors, borderColor: "#0c1220", borderWidth: 2 }] },
      options: {
        cutout: "65%",
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: "right", labels: { color: "#7a9bbf", boxWidth: 12 } },
          tooltip: {
            enabled: true,
            callbacks: {
              label: (ctx) => {
                const value = ctx.raw || 0;
                const pct = snap.total > 0 ? ((value / snap.total) * 100).toFixed(1) : "0.0";
                return ` ${ctx.label}: ${value.toLocaleString()} (${pct}%)`;
              },
            },
          },
        },
      },
      plugins: [centerText, {
        id: "segmentPct",
        afterDraw(chart) {
          const { ctx, chartArea } = chart;
          if (!chartArea) return;
          const meta = chart.getDatasetMeta(0);
          const total = snap.total || 1;
          ctx.save();
          ctx.font = "600 11px 'JetBrains Mono', monospace";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          meta.data.forEach((arc, i) => {
            const value = data[i] || 0;
            const pct = ((value / total) * 100);
            if (pct < 3) return; // too small to read
            const angle = (arc.startAngle + arc.endAngle) / 2;
            const r = (arc.innerRadius + arc.outerRadius) / 2;
            const x = arc.x + Math.cos(angle) * r;
            const y = arc.y + Math.sin(angle) * r;
            ctx.fillStyle = "#0c1220";
            ctx.fillText(`${pct.toFixed(0)}%`, x, y);
          });
          ctx.restore();
        },
      }],
    };
  }, [ready, snap]);

  // Chart 2 — Top 10 industries by ROI (horizontal bar)
  useChart(c2, () => {
    if (!ready) return null;
    const labels = snap.industries.map((x) => x.k);
    const data = snap.industries.map((x) => Math.round(x.avg * 100) / 100);
    const n = Math.max(labels.length - 1, 1);
    const colors = labels.map((_, i) => `hsl(${180 + (90 * i) / n}, 80%, 60%)`);
    return {
      type: "bar",
      data: { labels, datasets: [{ label: "Avg ROI %", data, backgroundColor: colors, borderWidth: 0 }] },
      options: {
        indexAxis: "y",
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#7a9bbf" }, grid: { color: "#1e2d42" } },
          y: { ticks: { color: "#7a9bbf" }, grid: { color: "transparent" } },
        },
      },
    };
  }, [ready, snap]);

  // Chart 3 — Budget vs Savings scatter
  useChart(c3, () => {
    if (!ready) return null;
    const datasets = Object.keys(snap.scatter)
      .filter((k) => snap.scatter[k].length)
      .map((k) => ({
        label: k,
        data: snap.scatter[k],
        backgroundColor: STATUS_RGBA[k] || "rgba(122,155,191,0.5)",
        pointRadius: 3,
        pointHoverRadius: 6,
      }));
    return {
      type: "scatter",
      data: { datasets },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { position: "top", labels: { color: "#7a9bbf", boxWidth: 10 } } },
        scales: {
          x: {
            title: { display: true, text: "Budget (USD)", color: "#7a9bbf" },
            ticks: { color: "#7a9bbf", callback: fmtAxis },
            grid: { color: "#1e2d42" },
          },
          y: {
            title: { display: true, text: "Annual Savings (USD)", color: "#7a9bbf" },
            ticks: { color: "#7a9bbf", callback: fmtAxis },
            grid: { color: "#1e2d42" },
          },
        },
      },
    };
  }, [ready, snap]);

  // Chart 4 — Automation type volume
  useChart(c4, () => {
    if (!ready) return null;
    const labels = snap.types.map(([k]) => k);
    const data = snap.types.map(([, v]) => v);
    const n = Math.max(labels.length - 1, 1);
    const colors = labels.map((_, i) => `hsl(${180 + (180 * i) / n}, 80%, 60%)`);
    return {
      type: "bar",
      data: { labels, datasets: [{ label: "Rows", data, backgroundColor: colors, borderWidth: 0 }] },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { ticks: { color: "#7a9bbf", maxRotation: 45, minRotation: 0 }, grid: { color: "transparent" } },
          y: { ticks: { color: "#7a9bbf" }, grid: { color: "#1e2d42" } },
        },
      },
    };
  }, [ready, snap]);

  return (
    <div className="ao-overlay" role="dialog" aria-modal="true" aria-label="Stream analytics snapshot">
      <header className="ao-header">
        <div className="ao-title">📊 STREAM SNAPSHOT — Analytics frozen at tick {snapshotTick}</div>
        <button type="button" className="ao-close" onClick={onClose} aria-label="Close analytics overlay" title="Close (Esc)">×</button>
      </header>

      {!ready ? (
        <div className="ao-loading">Computing snapshot…</div>
      ) : (
        <div className="ao-grid">
          <div className="ao-card">
            <div className="ao-card-title">Status Distribution</div>
            <div className="ao-canvas-wrap"><canvas ref={c1} /></div>
          </div>
          <div className="ao-card">
            <div className="ao-card-title">Top 10 Industries by ROI</div>
            <div className="ao-canvas-wrap"><canvas ref={c2} /></div>
          </div>
          <div className="ao-card">
            <div className="ao-card-title">Budget vs Savings</div>
            <div className="ao-canvas-wrap"><canvas ref={c3} /></div>
          </div>
          <div className="ao-card">
            <div className="ao-card-title">Automation Type Volume</div>
            <div className="ao-canvas-wrap"><canvas ref={c4} /></div>
          </div>
        </div>
      )}

      <footer className="ao-footer">
        Snapshot taken at: {snapshotTime} · {snap.total.toLocaleString()} rows analyzed
      </footer>
    </div>
  );
}

// Memoize against parent's 200ms tick. snapshotTick is set ONCE when the
// overlay opens, so this re-renders only on open/close.
const AnalyticsOverlay = memo(AnalyticsOverlayImpl, (a, b) =>
  a.engine === b.engine && a.snapshotTick === b.snapshotTick && a.onClose === b.onClose
);
export default AnalyticsOverlay;
