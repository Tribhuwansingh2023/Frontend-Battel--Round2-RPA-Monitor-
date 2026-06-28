import { useEffect, useRef } from "react";

// Confirmation modal for incoming #preset= shared URLs.
// Captures the user's pre-apply snapshot and offers Apply / Cancel.
// After Apply, the parent surfaces an Undo affordance via toast.
export default function SharedPresetConfirm({ payload, onApply, onCancel }) {
  const ref = useRef(null);
  const lastFocusRef = useRef(null);

  useEffect(() => {
    lastFocusRef.current = document.activeElement;
    setTimeout(() => ref.current?.focus(), 0);
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onCancel(); }
      if (e.key === "Enter") { e.preventDefault(); onApply(); }
    };
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("keydown", onKey);
      try { lastFocusRef.current?.focus?.(); } catch {}
    };
  }, [onApply, onCancel]);

  const snap = payload?.s || {};
  const name = payload?.name || "Shared preset";
  const filterCount = Object.values(snap.filters || {}).reduce(
    (n, arr) => n + (Array.isArray(arr) ? arr.length : 0), 0
  );
  const colCount = Array.isArray(snap.visibleColumns) ? snap.visibleColumns.length : 0;
  const sortCount = Array.isArray(snap.sortConfig) ? snap.sortConfig.length : 0;
  const paused = !!snap.paused;
  const search = snap.search || "";

  return (
    <div className="modal-backdrop" role="presentation" onClick={onCancel}>
      <div
        className="modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="spc-title"
        aria-describedby="spc-desc"
        ref={ref}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <h2 id="spc-title">Apply shared preset?</h2>
          <button className="btn-link" onClick={onCancel} aria-label="Close confirmation">✕</button>
        </div>
        <div id="spc-desc" className="modal-body">
          <p style={{ margin: 0, color: "var(--c-muted)", fontSize: 12 }}>
            A teammate's preset is encoded in this URL. Applying it replaces your
            current filters, sort, visible columns, date range and pause state.
            We'll keep a one-click rollback for 20 seconds.
          </p>
          <div className="preset-summary">
            <div><strong>Name</strong><span>{name}</span></div>
            <div><strong>Search</strong><span>{search || "—"}</span></div>
            <div><strong>Filters</strong><span>{filterCount} value(s)</span></div>
            <div><strong>Sort</strong><span>{sortCount} column(s)</span></div>
            <div><strong>Visible cols</strong><span>{colCount}</span></div>
            <div><strong>Stream</strong><span>{paused ? "paused" : "live"}</span></div>
          </div>
        </div>
        <div className="modal-actions">
          <button className="btn" onClick={onCancel} aria-label="Keep my current view">
            Keep current view
          </button>
          <button className="btn btn-primary" onClick={onApply} aria-label="Apply shared preset">
            Apply preset
          </button>
        </div>
      </div>
    </div>
  );
}
