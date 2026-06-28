import { useEffect, useRef } from "react";

function timeFmt(ts) {
  const d = new Date(ts);
  const hh = String(d.getHours()).padStart(2, "0");
  const mm = String(d.getMinutes()).padStart(2, "0");
  const ss = String(d.getSeconds()).padStart(2, "0");
  return `${hh}:${mm}:${ss}`;
}

export default function AnnouncementLog({ engine, onClose }) {
  const listRef = useRef(null);
  const items = engine.announcements;
  const last = items.length ? items[items.length - 1].id : 0;

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [last]);

  return (
    <div
      className="ann-log"
      role="log"
      aria-label="Live announcement log"
      aria-live="off"
    >
      <header className="ann-head">
        <span className="ann-title">
          <span className="dot-live" aria-hidden="true" /> A11y Announcements
          <span className="ann-count">{items.length}</span>
        </span>
        <div className="ann-actions">
          <button
            className="btn-link"
            onClick={() => engine.clearAnnouncements()}
            aria-label="Clear announcement log"
          >
            clear
          </button>
          <button
            className="btn-link"
            onClick={onClose}
            aria-label="Hide announcement log"
            title="Hide (L)"
          >
            hide
          </button>
        </div>
      </header>
      <ol ref={listRef} className="ann-list">
        {items.length === 0 && (
          <li className="ann-empty">
            No announcements yet — try filtering, sorting or pausing.
          </li>
        )}
        {items.map((a) => (
          <li key={a.id} className="ann-item">
            <span className="ann-ts">{timeFmt(a.ts)}</span>
            <span className="ann-msg">{a.msg}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
