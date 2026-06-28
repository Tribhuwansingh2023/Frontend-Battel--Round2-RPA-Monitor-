export default function ExportProgress({ done, total, phase, onCancel }) {
  const pct = total ? Math.round((done / total) * 100) : 0;
  const cancelled = phase === "cancelled";
  const done_ = phase === "done";
  const label =
    cancelled ? "Cancelled" :
    done_ ? "Saved" :
    phase === "encoding" ? `Encoding ${done.toLocaleString()} / ${total.toLocaleString()}` :
    "Preparing export…";
  const showCancel = !!onCancel && !done_ && !cancelled;
  return (
    <div
      className="export-progress"
      role="status"
      aria-live="polite"
      aria-label={`CSV export ${pct}% ${cancelled ? "cancelled" : "complete"}`}
    >
      <div className="ep-head">
        <span className="ep-title">⤓ CSV Export</span>
        <span className="ep-pct">{cancelled ? "—" : pct + "%"}</span>
      </div>
      <div className="ep-bar" aria-hidden="true">
        <div
          className={`ep-fill ${cancelled ? "ep-fill-cancel" : ""}`}
          style={{ width: (cancelled ? 0 : pct) + "%" }}
        />
      </div>
      <div className="ep-meta">
        <span>{label}</span>
        {showCancel && (
          <button
            className="btn btn-warn btn-xs"
            onClick={onCancel}
            aria-label="Cancel CSV export and terminate worker"
            title="Stop the worker now"
          >
            ✕ Cancel
          </button>
        )}
      </div>
    </div>
  );
}
