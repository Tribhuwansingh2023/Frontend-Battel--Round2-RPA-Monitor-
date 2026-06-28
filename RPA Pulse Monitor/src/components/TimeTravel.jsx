import { useEffect, useMemo, useRef, useState } from "react";

// Rewind / replay the last 120s of stream metrics. The engine maintains a
// rolling KPI timeline (~3 Hz). Scrubbing the slider shows the historical
// KPI snapshot and a mini batch-rate sparkline. Replay animates from the
// chosen point back to live, keeping KPI charts in sync with the cursor.
export default function TimeTravel({ engine, tick }) {
  const [open, setOpen] = useState(false);
  const [pos, setPos] = useState(1); // 0..1 of the visible window
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(2);
  const rafRef = useRef(0);
  const lastRef = useRef(0);

  const tl = engine.getKpiTimeline();
  const span = useMemo(() => {
    if (tl.length < 2) return { t0: Date.now(), t1: Date.now(), len: 0 };
    return { t0: tl[0].t, t1: tl[tl.length - 1].t, len: tl.length };
  }, [tl, tick]);

  // Keep cursor at "live" until user moves it
  const userMovedRef = useRef(false);
  useEffect(() => {
    if (!userMovedRef.current) setPos(1);
  }, [tick]);

  const currentT = span.t0 + (span.t1 - span.t0) * pos;
  const snap = engine.getKpiAt(currentT);

  useEffect(() => {
    if (!playing) return;
    const step = (now) => {
      const dt = lastRef.current ? now - lastRef.current : 16;
      lastRef.current = now;
      setPos((p) => {
        const total = Math.max(span.t1 - span.t0, 1);
        const next = p + (dt * speed) / total;
        if (next >= 1) { setPlaying(false); return 1; }
        return next;
      });
      rafRef.current = requestAnimationFrame(step);
    };
    rafRef.current = requestAnimationFrame(step);
    return () => { cancelAnimationFrame(rafRef.current); lastRef.current = 0; };
  }, [playing, speed, span.t0, span.t1]);

  // Push playback marker into the engine so KPIs can subscribe later
  useEffect(() => {
    if (pos >= 0.999) engine.setPlayback(null);
    else engine.setPlayback(currentT);
    return () => engine.setPlayback(null);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentT, pos]);

  const onSlide = (e) => {
    userMovedRef.current = true;
    setPlaying(false);
    setPos(Number(e.target.value));
  };
  const jumpLive = () => {
    userMovedRef.current = false;
    setPos(1);
    setPlaying(false);
  };
  const togglePlay = () => {
    if (pos >= 0.999) setPos(0);
    setPlaying((p) => !p);
  };

  // Sparkline for batch rate across timeline
  const w = 280, h = 30;
  const path = useMemo(() => {
    if (tl.length < 2) return "";
    const maxR = Math.max(1, ...tl.map((p) => p.rate || 0));
    return tl.map((p, i) => {
      const x = (i / (tl.length - 1)) * w;
      const y = h - ((p.rate || 0) / maxR) * (h - 2) - 1;
      return `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(" ");
  }, [tl, tick]);

  const cursorX = w * pos;
  const secondsBack = Math.max(0, Math.round((span.t1 - currentT) / 100) / 10);

  return (
    <section className={`tt-panel ${open ? "is-open" : ""}`} aria-label="Time-travel playback">
      <button
        className="tt-toggle"
        onClick={() => setOpen((o) => !o)}
        aria-expanded={open}
        aria-controls="tt-body"
        title="Rewind the last 120 seconds of stream activity"
      >
        ⏪ Time-Travel <span className="muted">{tl.length}pts · {Math.round((span.t1 - span.t0) / 1000)}s</span>
      </button>
      {open && (
        <div id="tt-body" className="tt-body">
          <div className="tt-spark" aria-hidden="true">
            <svg width={w} height={h}>
              <path d={path} fill="none" stroke="var(--c-accent)" strokeWidth="1.2" />
              <line x1={cursorX} x2={cursorX} y1="0" y2={h} stroke="var(--c-amber)" strokeWidth="1" />
            </svg>
          </div>
          <div className="tt-controls">
            <button className="btn btn-xs" onClick={togglePlay} aria-label={playing ? "Pause replay" : "Start replay"}>
              {playing ? "⏸" : "▶"}
            </button>
            <input
              type="range" min="0" max="1" step="0.001"
              value={pos}
              onChange={onSlide}
              aria-label="Time-travel scrub position"
              className="tt-range"
            />
            <select
              className="tt-speed"
              value={speed}
              onChange={(e) => setSpeed(Number(e.target.value))}
              aria-label="Replay speed"
            >
              <option value={1}>1×</option>
              <option value={2}>2×</option>
              <option value={4}>4×</option>
              <option value={8}>8×</option>
            </select>
            <button className="btn btn-xs" onClick={jumpLive} aria-label="Jump back to live">
              ⏭ Live
            </button>
          </div>
          <div className="tt-readout" role="status" aria-live="polite">
            <span>T−{secondsBack}s</span>
            {snap ? (
              <>
                <span>processed <strong>{snap.totalProcessed.toLocaleString()}</strong></span>
                <span>robots <strong>{snap.activeRobots.toLocaleString()}</strong></span>
                <span>savings <strong>${Math.round(snap.cumulativeSavings).toLocaleString()}</strong></span>
                <span>view <strong>{snap.view.toLocaleString()}</strong></span>
                <span>rate <strong>{Math.round(snap.rate || 0).toLocaleString()}</strong>/s</span>
              </>
            ) : <span className="muted">no samples yet</span>}
          </div>
        </div>
      )}
    </section>
  );
}
