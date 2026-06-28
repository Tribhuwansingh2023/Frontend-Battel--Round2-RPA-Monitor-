import { useEffect, useRef, useState } from "react";

export default function AlertRules({ engine }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  const r = engine.alertRules;

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const setNum = (k) => (e) => {
    const n = parseFloat(e.target.value);
    if (!Number.isFinite(n)) return;
    engine.updateRules({ [k]: n });
  };

  return (
    <div className="dropdown" ref={ref}>
      <button
        className={`btn ${r.enabled ? "btn-primary" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={`Alert rules, currently ${r.enabled ? "enabled" : "disabled"}`}
        title="Configure live alert thresholds"
      >
        ⚠ Alerts
      </button>
      {open && (
        <div className="dropdown-menu" role="dialog" style={{ width: 280 }}>
          <div className="dropdown-head">
            <span>Live Alert Rules</span>
            <button className="btn-link" onClick={() => engine.resetRules()} aria-label="Reset alert rules">
              reset
            </button>
          </div>
          <div style={{ padding: 10, display: "flex", flexDirection: "column", gap: 10 }}>
            <label className="rule-row">
              <input
                type="checkbox"
                checked={r.enabled}
                onChange={(e) => engine.updateRules({ enabled: e.target.checked })}
                aria-label="Enable alert evaluation"
              />
              <span>Enable rule evaluation</span>
            </label>
            <label className="rule-row">
              <input
                type="checkbox"
                checked={r.failStatus}
                onChange={(e) => engine.updateRules({ failStatus: e.target.checked })}
                aria-label="Alert on Failed status"
              />
              <span>Status = "Failed"</span>
            </label>
            <label className="rule-field">
              <span>ROI % below</span>
              <input
                type="number"
                step="1"
                value={r.roiBelow}
                onChange={setNum("roiBelow")}
                aria-label="ROI percent threshold (alerts when below)"
              />
            </label>
            <label className="rule-field">
              <span>Budget above ($)</span>
              <input
                type="number"
                step="100000"
                value={r.budgetAbove}
                onChange={setNum("budgetAbove")}
                aria-label="Budget USD threshold (alerts when above)"
              />
            </label>
            <label className="rule-field">
              <span>Savings above ($)</span>
              <input
                type="number"
                step="50000"
                value={r.savingsAbove}
                onChange={setNum("savingsAbove")}
                aria-label="Savings USD threshold (alerts when above)"
              />
            </label>
            <small style={{ color: "var(--c-muted)", fontFamily: "var(--font-mono)", fontSize: 10 }}>
              Matching rows flash + announce. Throttled to one summary per 1.5s.
            </small>
          </div>
        </div>
      )}
    </div>
  );
}
