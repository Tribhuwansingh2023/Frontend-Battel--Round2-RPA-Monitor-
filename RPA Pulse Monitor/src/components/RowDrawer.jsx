import { useEffect, useRef } from "react";

const FIELDS = [
  ["project_id", "Project ID"],
  ["project_name", "Project Name"],
  ["company_id", "Company"],
  ["project_status", "Status"],
  ["automation_type", "Automation Type"],
  ["robots_deployed", "Robots Deployed"],
  ["budget_usd", "Budget (USD)"],
  ["annual_savings_usd", "Annual Savings (USD)"],
  ["roi_percent", "ROI %"],
  ["department", "Department"],
  ["implementation_partner", "Partner"],
  ["country", "Country"],
  ["industry", "Industry"],
  ["employee_hours_saved", "Hours Saved"],
  ["ai_enabled", "AI Enabled"],
  ["cloud_deployment", "Cloud"],
  ["start_date", "Start Date"],
  ["completion_date", "Completion Date"],
];

const MONEY = new Set(["budget_usd", "annual_savings_usd"]);
const NUM = new Set(["robots_deployed", "employee_hours_saved"]);

function fmt(key, v) {
  if (v == null || v === "") return "—";
  if (MONEY.has(key)) return "$" + Math.round(Number(v) || 0).toLocaleString("en-US");
  if (NUM.has(key)) return Number(v).toLocaleString("en-US");
  if (key === "roi_percent") return (Math.round(Number(v) * 100) / 100).toFixed(2) + "%";
  if (key === "ai_enabled") return v === true || v === "true" || v === "True" ? "Yes" : "No";
  return String(v);
}

export default function RowDrawer({ row, onClose }) {
  const closeRef = useRef(null);
  const open = !!row;

  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    };
    document.addEventListener("keydown", onKey);
    // Focus close button for keyboard users
    closeRef.current?.focus();
    return () => document.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isFail = row.project_status === "Failed";
  const isNegRoi = (row._roi ?? row.roi_percent) < 0;

  return (
    <div
      className="drawer-overlay"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-labelledby="drawer-title"
    >
      <aside
        className="drawer"
        onClick={(e) => e.stopPropagation()}
      >
        <header className="drawer-head">
          <div>
            <div className="drawer-eyebrow">Project Record</div>
            <h2 id="drawer-title" className="drawer-title">
              {row.project_name}
            </h2>
            <div className="drawer-sub">
              {row.project_id} · {row.company_id}
            </div>
          </div>
          <button
            ref={closeRef}
            className="btn"
            onClick={onClose}
            aria-label="Close project details drawer"
          >
            ✕ Close
          </button>
        </header>

        {(isFail || isNegRoi) && (
          <div
            className={`drawer-alert ${isFail ? "alert-fail" : "alert-warn"}`}
            role="alert"
          >
            {isFail
              ? "⚠ Project flagged FAILED — review root cause."
              : "⚠ Negative ROI detected — investment underwater."}
          </div>
        )}

        <dl className="drawer-grid">
          {FIELDS.map(([k, label]) => (
            <div key={k} className="drawer-cell">
              <dt>{label}</dt>
              <dd>{fmt(k, row[k])}</dd>
            </div>
          ))}
        </dl>
      </aside>
    </div>
  );
}
