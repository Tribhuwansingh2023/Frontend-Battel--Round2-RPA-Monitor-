import { useEffect, useState } from "react";

// Sticky banner shown directly below the toolbar while the stream is paused.
// Polls the engine's queued buffer every 200ms so the count animates live
// even if no other state in the tree changes.
export default function PauseBanner({ engine, onOpenAnalytics }) {
  const [queued, setQueued] = useState(() => engine.queuedCount());
  const [prev, setPrev] = useState(queued);

  useEffect(() => {
    const id = setInterval(() => {
      const n = engine.queuedCount();
      setQueued((cur) => {
        if (cur !== n) setPrev(cur);
        return n;
      });
    }, 200);
    return () => clearInterval(id);
  }, [engine]);

  const delta = Math.max(0, queued - prev);

  return (
    <div
      className="pause-banner"
      role="status"
      aria-live="polite"
      aria-label={`Stream paused, ${queued} rows queued`}
    >
      <span className="pb-icon" aria-hidden="true">⏸</span>
      <span className="pb-title">STREAM PAUSED</span>
      <span className="pb-sub">— buffering live data in background</span>
      <span className="pb-spacer" />
      <span className="pb-count" key={queued}>
        +{queued.toLocaleString()} rows queued
      </span>
      {delta > 0 && (
        <span className="pb-delta" aria-hidden="true">▲ {delta.toLocaleString()}</span>
      )}
      <button
        type="button"
        className="pb-analytics"
        onClick={onOpenAnalytics}
        aria-label="Open analytics snapshot overlay"
        title="Analytics View (shortcut: A)"
      >
        📊 Analytics View
      </button>
      <button
        type="button"
        className="pb-resume"
        onClick={() => engine.resume()}
        aria-label="Resume stream and flush buffered rows"
      >
        ▶ RESUME
      </button>
    </div>
  );
}
