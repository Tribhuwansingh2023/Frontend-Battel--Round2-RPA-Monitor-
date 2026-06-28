import { useEffect, useMemo, useRef, useState } from "react";

function num(v, fb = 0) {
  const n = parseFloat(v);
  return Number.isFinite(n) ? n : fb;
}

export default function AlertRuleTester({ engine, tick }) {
  const [open, setOpen] = useState(false);
  const [pickQ, setPickQ] = useState("");
  const [draft, setDraft] = useState({
    project_id: "SAMPLE-001",
    project_name: "Sample Project",
    project_status: "Failed",
    roi_percent: -5,
    budget_usd: 1_250_000,
    annual_savings_usd: 750_000,
  });
  // Editable rule thresholds previewed live. Saved via the explicit button.
  const [ruleDraft, setRuleDraft] = useState(() => ({ ...engine.alertRules }));
  useEffect(() => { setRuleDraft({ ...engine.alertRules }); }, [engine.alertRules, tick]);
  const ref = useRef(null);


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

  // Always recompute against the latest rules + draft.
  const candidate = useMemo(() => ({
    project_id: draft.project_id,
    project_name: draft.project_name,
    project_status: draft.project_status,
    roi_percent: num(draft.roi_percent),
    budget_usd: num(draft.budget_usd),
    annual_savings_usd: num(draft.annual_savings_usd),
  }), [draft]);

  // Preview rules use the user's draft thresholds so the panel reflects edits
  // immediately, even before they're saved into the active rule set.
  const previewRules = useMemo(() => ({
    ...engine.alertRules,
    roiBelow: num(ruleDraft.roiBelow, engine.alertRules.roiBelow),
    budgetAbove: num(ruleDraft.budgetAbove, engine.alertRules.budgetAbove),
    savingsAbove: num(ruleDraft.savingsAbove, engine.alertRules.savingsAbove),
    failStatus: !!ruleDraft.failStatus,
  }), [ruleDraft, engine.alertRules]);

  const result = useMemo(
    () => engine.testRowAgainstRules(candidate, previewRules),
    [engine, candidate, previewRules, tick]
  );

  const isDirty = useMemo(() => {
    const a = engine.alertRules;
    return (
      num(ruleDraft.roiBelow) !== a.roiBelow ||
      num(ruleDraft.budgetAbove) !== a.budgetAbove ||
      num(ruleDraft.savingsAbove) !== a.savingsAbove ||
      !!ruleDraft.failStatus !== !!a.failStatus
    );
  }, [ruleDraft, engine.alertRules]);

  const saveThresholds = () => {
    engine.updateRules({
      roiBelow: num(ruleDraft.roiBelow, engine.alertRules.roiBelow),
      budgetAbove: num(ruleDraft.budgetAbove, engine.alertRules.budgetAbove),
      savingsAbove: num(ruleDraft.savingsAbove, engine.alertRules.savingsAbove),
      failStatus: !!ruleDraft.failStatus,
    });
    try {
      window.dispatchEvent(new CustomEvent("rpa:toast", {
        detail: { kind: "success", text: "Alert thresholds saved." }
      }));
    } catch {}
  };


  // Use the selected row if available; otherwise top of view.
  const pickFromGrid = (mode) => {
    const view = engine.getView();
    let row = null;
    if (mode === "selected") row = engine.getRow(engine.selectedId);
    if (!row) row = view[0];
    if (!row) return;
    setDraft({
      project_id: row.project_id,
      project_name: row.project_name,
      project_status: row.project_status,
      roi_percent: row.roi_percent ?? 0,
      budget_usd: row.budget_usd ?? 0,
      annual_savings_usd: row.annual_savings_usd ?? 0,
    });
    engine.announce(`Loaded row ${row.project_id} into rule tester.`);
  };

  const searchPick = useMemo(() => {
    const q = pickQ.trim().toLowerCase();
    if (!q) return [];
    const out = [];
    for (const r of engine.getView()) {
      const hay = (r.project_id + " " + (r.project_name || "")).toLowerCase();
      if (hay.indexOf(q) !== -1) {
        out.push(r);
        if (out.length >= 8) break;
      }
    }
    return out;
  }, [pickQ, tick, engine]);

  const matched = result.matched;
  const headerBadge =
    matched.length === 0 ? "no triggers" :
    matched.length === 1 ? "1 trigger" : `${matched.length} triggers`;

  return (
    <div className="dropdown" ref={ref}>
      <button
        className={`btn ${matched.length ? "btn-warn" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Open alert rule tester"
        title="Preview alert rule matches for a sample row"
      >
        🧪 Test Rules
        {matched.length > 0 && <span className="badge badge-amber">{matched.length}</span>}
      </button>
      {open && (
        <div className="dropdown-menu" role="dialog" aria-label="Alert rule tester" style={{ width: 360 }}>
          <div className="dropdown-head">
            <span>Alert Rule Tester</span>
            <span style={{ color: "var(--c-muted)" }}>{headerBadge}</span>
          </div>

          <div style={{ padding: 10, borderBottom: "1px solid var(--c-border)", display: "flex", gap: 6, flexWrap: "wrap" }}>
            <button className="btn btn-xs" onClick={() => pickFromGrid("selected")}>
              Use selected row
            </button>
            <button className="btn btn-xs" onClick={() => pickFromGrid("first")}>
              Use top of view
            </button>
          </div>

          <div style={{ padding: 10, borderBottom: "1px solid var(--c-border)" }}>
            <input
              className="search"
              style={{ width: "100%", fontSize: 11, padding: "4px 8px" }}
              placeholder="Find row by ID or name…"
              value={pickQ}
              onChange={(e) => setPickQ(e.target.value)}
              aria-label="Search rows for the rule tester"
            />
            {searchPick.length > 0 && (
              <div className="tester-pick-list">
                {searchPick.map((r) => (
                  <button
                    key={r.project_id}
                    className="tester-pick"
                    onClick={() => {
                      setDraft({
                        project_id: r.project_id,
                        project_name: r.project_name,
                        project_status: r.project_status,
                        roi_percent: r.roi_percent ?? 0,
                        budget_usd: r.budget_usd ?? 0,
                        annual_savings_usd: r.annual_savings_usd ?? 0,
                      });
                      setPickQ("");
                    }}
                  >
                    <strong>{r.project_id}</strong>
                    <small>{r.project_name}</small>
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ padding: 10, display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            <label className="rule-field" style={{ gridColumn: "1 / -1" }}>
              <span>Project name</span>
              <input
                value={draft.project_name}
                onChange={(e) => setDraft({ ...draft, project_name: e.target.value })}
              />
            </label>
            <label className="rule-field">
              <span>Status</span>
              <select
                value={draft.project_status}
                onChange={(e) => setDraft({ ...draft, project_status: e.target.value })}
              >
                {["Active", "Completed", "Failed", "Paused", "Pending"].map((s) => (
                  <option key={s} value={s}>{s}</option>
                ))}
              </select>
            </label>
            <label className="rule-field">
              <span>ROI %</span>
              <input
                type="number" step="0.5"
                value={draft.roi_percent}
                onChange={(e) => setDraft({ ...draft, roi_percent: e.target.value })}
              />
            </label>
            <label className="rule-field">
              <span>Budget $</span>
              <input
                type="number" step="50000"
                value={draft.budget_usd}
                onChange={(e) => setDraft({ ...draft, budget_usd: e.target.value })}
              />
            </label>
            <label className="rule-field">
              <span>Savings $</span>
              <input
                type="number" step="25000"
                value={draft.annual_savings_usd}
                onChange={(e) => setDraft({ ...draft, annual_savings_usd: e.target.value })}
              />
            </label>
          </div>

          <div className="rule-thresholds" style={{ padding: 10, borderTop: "1px solid var(--c-border)" }}>
            <div className="rule-thresh-head">
              <strong>Live thresholds (preview)</strong>
              {isDirty && <span className="badge badge-amber">unsaved</span>}
            </div>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8, marginTop: 6 }}>
              <label className="rule-field">
                <span>ROI &lt; %</span>
                <input
                  type="number" step="0.5"
                  value={ruleDraft.roiBelow}
                  onChange={(e) => setRuleDraft({ ...ruleDraft, roiBelow: e.target.value })}
                />
              </label>
              <label className="rule-field">
                <span>Budget &gt; $</span>
                <input
                  type="number" step="100000"
                  value={ruleDraft.budgetAbove}
                  onChange={(e) => setRuleDraft({ ...ruleDraft, budgetAbove: e.target.value })}
                />
              </label>
              <label className="rule-field">
                <span>Savings &gt; $</span>
                <input
                  type="number" step="50000"
                  value={ruleDraft.savingsAbove}
                  onChange={(e) => setRuleDraft({ ...ruleDraft, savingsAbove: e.target.value })}
                />
              </label>
              <label className="rule-field rule-field-check">
                <input
                  type="checkbox"
                  checked={!!ruleDraft.failStatus}
                  onChange={(e) => setRuleDraft({ ...ruleDraft, failStatus: e.target.checked })}
                />
                <span>Flag "Failed" status</span>
              </label>
            </div>
          </div>

          <div className="tester-results" role="status" aria-live="polite">
            {!result.enabled && (
              <div className="tester-warn">
                Rule evaluation is disabled — enable it in the Alerts menu to see live highlights.
              </div>
            )}
            {result.results.map((r) => (
              <div
                key={r.key}
                className={`tester-row ${r.triggered ? "is-trig kind-" + r.kind : "is-quiet"}`}
              >
                <span className="tester-dot" aria-hidden="true" />
                <div className="tester-row-body">
                  <strong>{r.label}</strong>
                  <small>{r.detail}</small>
                </div>
                <span className="tester-flag">
                  {r.triggered ? "MATCH" : "—"}
                </span>
              </div>
            ))}
          </div>

          <div style={{ padding: 8, borderTop: "1px solid var(--c-border)", display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8 }}>
            <button
              className="btn-link"
              onClick={() => engine.announce(
                matched.length
                  ? `Tester: ${matched.map((m) => m.label).join(", ")}.`
                  : "Tester: no rules triggered for this row."
              )}
              aria-label="Announce tester result"
            >
              announce
            </button>
            <div style={{ display: "flex", gap: 6 }}>
              <button
                className="btn btn-xs"
                onClick={() => setRuleDraft({ ...engine.alertRules })}
                disabled={!isDirty}
                aria-label="Reset threshold edits"
                title="Discard unsaved threshold edits"
              >
                Reset
              </button>
              <button
                className="btn btn-primary btn-xs"
                onClick={saveThresholds}
                disabled={!isDirty}
                aria-label="Save previewed thresholds to the active alert rules"
                title="Persist these threshold values"
              >
                ✓ Save thresholds
              </button>
            </div>
          </div>

        </div>
      )}
    </div>
  );
}
