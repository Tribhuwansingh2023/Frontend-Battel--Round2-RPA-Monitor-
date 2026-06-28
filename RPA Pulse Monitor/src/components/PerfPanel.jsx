import { useEffect, useRef, useState } from "react";
import { gridPerf } from "../lib/gridPerf.js";

// Tracks FPS via rAF, render count via prop, and jank (frames > 50ms).
// Also surfaces engine batch telemetry: batches/sec, rows/sec, avg processing
// time, queue buffer size — the live HUD requested for streaming verification.
export default function PerfPanel({ renderCount, engine }) {

  const [stats, setStats] = useState({
    fps: 60,
    avgMs: 16,
    jankCount: 0,
    worstMs: 0,
    lastJankAt: 0,
  });
  const [grid, setGrid] = useState(() => ({ ...gridPerf.get() }));
  const rafRef = useRef(0);
  const lastRef = useRef(0);
  const framesRef = useRef([]);
  const jankRef = useRef(0);
  const worstRef = useRef(0);
  const lastJankRef = useRef(0);
  const tickRef = useRef(0);

  useEffect(() => {
    const loop = (t) => {
      if (lastRef.current) {
        const dt = t - lastRef.current;
        const frames = framesRef.current;
        frames.push(dt);
        if (frames.length > 60) frames.shift();
        if (dt > 50) {
          jankRef.current += 1;
          lastJankRef.current = t;
          if (dt > worstRef.current) worstRef.current = dt;
        }
      }
      lastRef.current = t;
      tickRef.current += 1;
      if (tickRef.current % 15 === 0) {
        const frames = framesRef.current;
        const avg = frames.reduce((a, b) => a + b, 0) / Math.max(1, frames.length);
        setStats({
          fps: Math.min(120, Math.round(1000 / Math.max(1, avg))),
          avgMs: Math.round(avg * 10) / 10,
          jankCount: jankRef.current,
          worstMs: Math.round(worstRef.current),
          lastJankAt: lastJankRef.current,
        });
      }
      rafRef.current = requestAnimationFrame(loop);
    };
    rafRef.current = requestAnimationFrame(loop);
    return () => {
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, []);

  // Throttle gridPerf UI updates to ~5Hz so the panel itself stays cheap.
  useEffect(() => {
    let pending = null;
    let last = 0;
    const unsub = gridPerf.subscribe((s) => {
      pending = s;
      const now = performance.now();
      if (now - last < 200) return;
      last = now;
      setGrid({ ...pending });
    });
    const id = setInterval(() => { if (pending) setGrid({ ...pending }); }, 250);
    return () => { unsub(); clearInterval(id); };
  }, []);

  const fpsColor =
    stats.fps >= 55 ? "var(--c-green)" : stats.fps >= 40 ? "var(--c-amber)" : "var(--c-red)";
  const recentJank = stats.lastJankAt && performance.now() - stats.lastJankAt < 2000;

  return (
    <div
      className="perf-panel"
      role="status"
      aria-label="Live performance metrics"
    >
      <button
        type="button"
        className="perf-close"
        aria-label="Hide performance panel"
        title="Hide performance panel (P)"
        onClick={() => { try { engine?.togglePanel?.("perf"); } catch {} }}
      >×</button>
      <div className="perf-row">
        <span className="perf-k">FPS</span>
        <span className="perf-v" style={{ color: fpsColor }}>
          {stats.fps}
        </span>
      </div>
      <div className="perf-row">
        <span className="perf-k">frame</span>
        <span className="perf-v">{stats.avgMs}ms</span>
      </div>
      <div className="perf-row">
        <span className="perf-k">renders</span>
        <span className="perf-v">{renderCount}</span>
      </div>
      <div className="perf-row">
        <span className="perf-k">jank</span>
        <span
          className="perf-v"
          style={{
            color: stats.jankCount > 0 ? "var(--c-amber)" : "var(--c-muted)",
          }}
        >
          {stats.jankCount}
          {stats.worstMs > 0 && <small> /{stats.worstMs}ms</small>}
        </span>
      </div>
      {engine && (() => {
        const m = engine.getBatchMetrics();
        return (
          <>
            <div className="perf-sep" aria-hidden="true" />
            <div className="perf-row">
              <span className="perf-k">batches/s</span>
              <span className="perf-v">{m.batchesPerSec.toFixed(1)}</span>
            </div>
            <div className="perf-row">
              <span className="perf-k">rows/s</span>
              <span className="perf-v">{Math.round(m.rowsPerSec).toLocaleString()}</span>
            </div>
            <div className="perf-row">
              <span className="perf-k">batch ms</span>
              <span className="perf-v" style={{ color: m.avgDurMs > 8 ? "var(--c-amber)" : "var(--c-muted)" }}>
                {m.avgDurMs.toFixed(2)}
              </span>
            </div>
            <div className="perf-row">
              <span className="perf-k">queue</span>
              <span className="perf-v" style={{ color: m.queue > 0 ? "var(--c-amber)" : "var(--c-muted)" }}>
                {m.queue.toLocaleString()}
              </span>
            </div>
          </>
        );
      })()}
      <div className="perf-sep" aria-hidden="true" />
      <div className="perf-row">
        <span className="perf-k">grid ms</span>
        <span
          className="perf-v"
          style={{ color: grid.lastRenderMs > 16 ? "var(--c-amber)" : grid.lastRenderMs > 33 ? "var(--c-red)" : "var(--c-muted)" }}
          title="Last VirtualGrid commit time (React reconcile + DOM write)"
        >
          {grid.lastRenderMs.toFixed(1)}
          <small> /avg {grid.avgRenderMs.toFixed(1)}</small>
        </span>
      </div>
      <div className="perf-row">
        <span className="perf-k">grid peak</span>
        <span
          className="perf-v"
          style={{ color: grid.worstRenderMs > 33 ? "var(--c-red)" : "var(--c-muted)" }}
          title="Worst grid commit since panel opened — click to reset"
          onClick={() => gridPerf.resetWorst()}
        >
          {grid.worstRenderMs.toFixed(1)}ms
        </span>
      </div>
      <div className="perf-row">
        <span className="perf-k">grid renders</span>
        <span className="perf-v">{grid.renderCount.toLocaleString()}</span>
      </div>
      <div className="perf-row">
        <span className="perf-k">rows shown</span>
        <span className="perf-v">{grid.rowsRendered}</span>
      </div>
      <div className="perf-row">
        <span className="perf-k">scroll/s</span>
        <span
          className="perf-v"
          style={{ color: grid.scrollEventsWindow > 200 ? "var(--c-amber)" : "var(--c-muted)" }}
          title="Native scroll events per second + ms spent in onScroll handler"
        >
          {grid.scrollEventsWindow}
          <small> /{grid.scrollMsWindow.toFixed(1)}ms</small>
        </span>
      </div>
      {recentJank && (
        <div className="perf-warn" role="alert">
          ⚠ recent jank
        </div>
      )}
    </div>
  );
}

