import { memo, useEffect } from "react";

// Slide-in inspector panel shown while the stream is paused.
// Isolated from the 200ms re-render tick via React.memo on (row, onClose).

const fmtMoney = (n) => {
  const v = Number(n);
  return "$" + (Number.isFinite(v) ? v : 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
};
const fmtDate = (s) => {
  if (!s) return null;
  const d = new Date(s);
  if (isNaN(d.getTime())) return String(s);
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
};
const isYes = (v) => v === true || v === 1 || v === "1" || (typeof v === "string" && /^(true|yes|y)$/i.test(v));

function statusColor(s) {
  switch (s) {
    case "Active": case "Running": return "#00ff88";
    case "Failed": return "#ff3366";
    case "Planned": case "Pending": return "#ffb800";
    case "Completed": return "#00d4ff";
    default: return "#7a9bbf";
  }
}

function Section({ icon, title, children }) {
  return (
    <div className="ri-section">
      <div className="ri-section-head">
        <span className="ri-section-icon" aria-hidden="true">{icon}</span>
        <span className="ri-section-title">{title}</span>
      </div>
      <div className="ri-fields">{children}</div>
    </div>
  );
}

function Field({ label, children, idx }) {
  return (
    <div className={`ri-field ${idx % 2 === 1 ? "ri-field-alt" : ""}`}>
      <div className="ri-label">{label}</div>
      <div className="ri-value">{children}</div>
    </div>
  );
}

function RowInspectorImpl({ row, onClose }) {
  useEffect(() => {
    const onKey = (e) => { if (e.key === "Escape") onClose?.(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  if (!row) return null;

  const completion = fmtDate(row.completion_date);
  const start = fmtDate(row.start_date);
  const ai = isYes(row.ai_enabled);
  const cloud = isYes(row.cloud_deployment);
  const roi = Number(row.roi_percent);
  const roiSafe = Number.isFinite(roi) ? roi : 0;
  const barW = Math.max(0, Math.min(roiSafe, 300)) / 300 * 100;
  const roiColor = roiSafe > 0 ? "#00ff88" : roiSafe < 0 ? "#ff3366" : "#ffb800";
  const hours = Number(row.employee_hours_saved);

  // Reset field index per section so the alt-row coloring is local
  let i1 = 0, i2 = 0, i3 = 0, i4 = 0, i5 = 0;

  return (
    <>
      <div className="ri-overlay" onClick={onClose} aria-hidden="true" />
      <aside
        className="ri-panel"
        role="dialog"
        aria-modal="true"
        aria-label={`Inspector for ${row.project_name || row.project_id}`}
      >
        <button
          type="button"
          className="ri-close"
          onClick={onClose}
          aria-label="Close inspector"
          title="Close (Esc)"
        >×</button>

        <header className="ri-header">
          <div className="ri-pid">{row.project_id}</div>
          <div className="ri-pname">{row.project_name || "—"}</div>
          <div className="ri-status">
            <span className="ri-dot" style={{ background: statusColor(row.project_status) }} />
            <span style={{ color: statusColor(row.project_status) }}>{row.project_status || "—"}</span>
          </div>
        </header>

        <div className="ri-body">
          <Section icon="🗂" title="Project Identity">
            <Field idx={i1++} label="Project ID">{row.project_id || "—"}</Field>
            <Field idx={i1++} label="Company ID">{row.company_id || "—"}</Field>
            <Field idx={i1++} label="Project Name">{row.project_name || "—"}</Field>
            <Field idx={i1++} label="Implementation Partner">{row.implementation_partner || "—"}</Field>
            <Field idx={i1++} label="Country">{row.country || "—"}</Field>
          </Section>

          <Section icon="📅" title="Timeline">
            <Field idx={i2++} label="Start Date">{start || "—"}</Field>
            <Field idx={i2++} label="Completion Date">
              {completion
                ? completion
                : <span style={{ color: "#ffb800" }}>— In Progress</span>}
            </Field>
            <Field idx={i2++} label="Project Status">
              <span style={{ color: statusColor(row.project_status) }}>
                ● {row.project_status || "—"}
              </span>
            </Field>
          </Section>

          <Section icon="🤖" title="Automation Profile">
            <Field idx={i3++} label="Automation Type">{row.automation_type || "—"}</Field>
            <Field idx={i3++} label="Robots Deployed">
              {Number(row.robots_deployed || 0).toLocaleString()}
            </Field>
            <Field idx={i3++} label="AI Enabled">
              {ai
                ? <span style={{ color: "#00d4ff" }}>◆ AI-Powered</span>
                : <span style={{ color: "#5a7a99" }}>◇ Standard</span>}
            </Field>
            <Field idx={i3++} label="Cloud Deployment">
              {cloud
                ? <span style={{ color: "#a855f7" }}>☁ Cloud</span>
                : <span style={{ color: "#5a7a99" }}>⊡ On-Premise</span>}
            </Field>
          </Section>

          <Section icon="💰" title="Financial Metrics">
            <Field idx={i4++} label="Budget (USD)">{fmtMoney(row.budget_usd)}</Field>
            <Field idx={i4++} label="Annual Savings (USD)">{fmtMoney(row.annual_savings_usd)}</Field>
            <Field idx={i4++} label="ROI Percent">
              <span style={{ color: roiColor, fontWeight: 600 }}>
                {roiSafe.toFixed(2)}%
              </span>
              <div className="ri-bar">
                <div
                  className="ri-bar-fill"
                  style={{ width: `${barW}%`, background: roiColor }}
                />
              </div>
            </Field>
          </Section>

          <Section icon="👥" title="Workforce Impact">
            <Field idx={i5++} label="Department">{row.department || "—"}</Field>
            <Field idx={i5++} label="Employee Hours Saved">
              {(Number.isFinite(hours) ? hours : 0).toLocaleString()} hrs
            </Field>
            <Field idx={i5++} label="Industry">{row.industry || "—"}</Field>
          </Section>
        </div>

        <footer className="ri-footer">
          ⏸ Stream is paused — inspector mode active
        </footer>
      </aside>
    </>
  );
}

// Memo on (row identity, onClose) — the 200ms tick in App.jsx will not
// trigger re-renders here because the parent passes a memoized onClose
// and a stable row reference (engine.getRow returns the same object until
// the row actually mutates).
const RowInspector = memo(RowInspectorImpl, (a, b) =>
  a.row === b.row && a.onClose === b.onClose
);
export default RowInspector;
