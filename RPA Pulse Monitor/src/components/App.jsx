import { useEffect, useReducer, useRef, useState, useCallback } from "react";
import { StateEngine } from "../engine/StateEngine.js";
import KpiDashboard from "./KpiDashboard.jsx";
import VirtualGrid from "./VirtualGrid.jsx";
import Toolbar from "./Toolbar.jsx";
import AnalyticsChart from "./AnalyticsChart.jsx";
import InfraToggles from "./InfraToggles.jsx";
import RowDrawer from "./RowDrawer.jsx";
import PerfPanel from "./PerfPanel.jsx";
import AnnouncementLog from "./AnnouncementLog.jsx";
import FilterPanel from "./FilterPanel.jsx";
import DateRangeFilter from "./DateRangeFilter.jsx";
import Toast, { toast } from "./Toast.jsx";
import SharedPresetConfirm from "./SharedPresetConfirm.jsx";
import SnapshotIO from "./SnapshotIO.jsx";
import TimeTravel from "./TimeTravel.jsx";
import DemoMode from "./DemoMode.jsx";
import PauseBanner from "./PauseBanner.jsx";
import RowInspector from "./RowInspector.jsx";
import AnalyticsOverlay from "./AnalyticsOverlay.jsx";

const LOG_KEY = "rpa_log_open_v1";
const PERF_KEY = "rpa_perf_open_v1";




export default function App() {
  const engineRef = useRef(null);
  if (!engineRef.current) engineRef.current = new StateEngine();
  const engine = engineRef.current;

  const [tick, force] = useReducer((x) => (x + 1) | 0, 0);
  const pendingRef = useRef(false);
  const rafRef = useRef(0);
  const renderCountRef = useRef(0);
  renderCountRef.current += 1;

  const [selectedRow, setSelectedRow] = useState(null);
  // Legacy migration: honor old PERF_KEY only on first load.
  if (!engine._perfMigrated) {
    try {
      const legacy = localStorage.getItem(PERF_KEY);
      if (legacy === "0") engine.setPanel("perf", false);
    } catch {}
    engine._perfMigrated = true;
  }
  const showPerf = !!engine.panels.perf;
  const setShowPerf = (v) => engine.setPanel("perf", typeof v === "function" ? v(showPerf) : v);
  const [showLog, setShowLog] = useState(() => {
    try { return localStorage.getItem(LOG_KEY) === "1"; } catch { return false; }
  });
  const [liveMsg, setLiveMsg] = useState("");
  const [demoOpen, setDemoOpen] = useState(false);
  const [inspectorRow, setInspectorRow] = useState(null);
  const [analyticsSnap, setAnalyticsSnap] = useState(null); // tick number when opened, or null
  const lastClickedRowRef = useRef(null);
  const searchRef = useRef(null);
  const lastAnnounceRef = useRef(0);
  const restoredRef = useRef(false);


  useEffect(() => {
    const schedule = () => {
      const a = engine.announcement;
      if (a && a.at !== lastAnnounceRef.current) {
        lastAnnounceRef.current = a.at;
        setLiveMsg(a.msg);
      }
      if (pendingRef.current) return;
      pendingRef.current = true;
      rafRef.current = requestAnimationFrame(() => {
        pendingRef.current = false;
        force();
      });
    };
    const unsub = engine.subscribe(schedule);
    return () => {
      unsub();
      if (rafRef.current) cancelAnimationFrame(rafRef.current);
    };
  }, [engine]);
  const [sharedPending, setSharedPending] = useState(null);
  const [undoState, setUndoState] = useState(null); // { name, snap, expires }
  const undoTimerRef = useRef(0);

  useEffect(() => {
    if (typeof window === "undefined") return;
    const m = window.location.hash.match(/(?:^#|&)preset=([^&]+)/);
    if (!m) return;
    const encoded = decodeURIComponent(m[1]);
    const payload = engine.decodeSharedSnapshot(encoded);
    try {
      const url = window.location.pathname + window.location.search;
      window.history.replaceState(null, "", url);
    } catch {}
    if (!payload || !payload.s) {
      engine.announce("Shared preset URL was invalid.");
      toast("Shared preset URL was invalid.", "warn");
      return;
    }
    setSharedPending({ payload, encoded });
  }, [engine]);

  const applyShared = useCallback(() => {
    if (!sharedPending) return;
    const prevSnap = engine.snapshotState();
    const ok = engine.applySharedSnapshot(sharedPending.encoded);
    const name = sharedPending.payload?.name || "shared preset";
    setSharedPending(null);
    if (!ok) {
      toast("Could not apply shared preset.", "warn");
      return;
    }
    toast(`Applied "${name}".`, "success");
    setUndoState({ name, snap: prevSnap, expires: Date.now() + 20000 });
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    undoTimerRef.current = setTimeout(() => setUndoState(null), 20000);
  }, [engine, sharedPending]);

  const cancelShared = useCallback(() => {
    setSharedPending(null);
    engine.announce("Shared preset dismissed. Current view kept.");
    toast("Shared preset dismissed. Current view kept.", "info");
  }, [engine]);

  const rollbackShared = useCallback(() => {
    if (!undoState) return;
    engine.restoreSnapshot(undoState.snap, {
      message: `Rolled back "${undoState.name}". Previous view restored.`,
    });
    toast(`Rolled back "${undoState.name}".`, "info");
    if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
    setUndoState(null);
  }, [engine, undoState]);






  // Wire data stream
  useEffect(() => {
    let cancelled = false;
    const start = () => {
      if (cancelled) return;
      const init = window.initializeRpaStream;
      if (typeof init !== "function") {
        setTimeout(start, 100);
        return;
      }
      init((batch) => {
        engine.process(batch);
      }, "/automation_projects.csv");
    };
    start();
    return () => { cancelled = true; };
  }, [engine]);

  // 5Hz repaint to clear flash classes — single interval, cleared on unmount.
  useEffect(() => {
    const id = setInterval(() => force(), 200);
    return () => clearInterval(id);
  }, []);

  // Engine teardown — clears the Map<uid, timeoutId> and subscribers so
  // nothing leaks across HMR or route unmount.
  useEffect(() => {
    return () => {
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      engine.destroy?.();
    };
  }, [engine]);

  // Resume persisted selection once rows have streamed in
  useEffect(() => {
    if (restoredRef.current || selectedRow) return;
    const id = engine.selectedId;
    if (!id) { restoredRef.current = true; return; }
    const row = engine.getRow(id);
    if (row) {
      setSelectedRow(row);
      restoredRef.current = true;
      engine.announce(`Restored selection: ${row.project_name || id}.`);
    }
  }, [tick, engine, selectedRow]);

  // Keep persisted selection live as row data mutates
  useEffect(() => {
    if (!selectedRow) return;
    const fresh = engine.getRow(selectedRow.project_id);
    if (fresh && fresh !== selectedRow) setSelectedRow(fresh);
  }, [tick, engine, selectedRow]);

  // Shared action handlers — used by both keyboard shortcuts AND the
  // mouse-clickable hint buttons in the header so the demo works without
  // touching the keyboard.
  const actions = {
    focusSearch: useCallback(() => {
      searchRef.current?.focus();
      searchRef.current?.select?.();
      engine.announce("Search focused.");
    }, [engine]),
    togglePause: useCallback(() => {
      engine.paused ? engine.resume() : engine.pause();
    }, [engine]),
    escape: useCallback(() => {
      if (inspectorRow) { setInspectorRow(null); return; }
      if (analyticsSnap != null) { setAnalyticsSnap(null); return; }
      if (selectedRow) {
        setSelectedRow(null);
        engine.setSelectedId(null);
      } else {
        engine.clearAllFilters();
      }
    }, [engine, selectedRow, inspectorRow, analyticsSnap]),
    exportCsv: useCallback(() => {
      // Delegate to the snapshot exporter (Ctrl/Cmd+Shift+E owner) so every
      // trigger path shares one implementation, one toast, one button state.
      try { window.dispatchEvent(new Event("rpa:snapshot-trigger")); } catch {}
    }, []),
    togglePerf: useCallback(() => {
      engine.togglePanel("perf");
      const next = !!engine.panels.perf;
      setShowPerf(next);
      try { localStorage.setItem(PERF_KEY, next ? "1" : "0"); } catch {}
    }, [engine]),
    toggleLog: useCallback(() => {
      setShowLog((s) => {
        const next = !s;
        try { localStorage.setItem(LOG_KEY, next ? "1" : "0"); } catch {}
        engine.announce(next ? "Announcement log opened." : "Announcement log hidden.");
        return next;
      });
    }, [engine]),
    announceShortcuts: useCallback(() => {
      engine.announce("Shortcuts: / search, space pause, esc clear, E export, P perf, L log, D demo mode.");
    }, [engine]),
    openDemo: useCallback(() => {
      setDemoOpen(true);
      engine.announce("Judge demo mode opened.");
    }, [engine]),
    openInspector: useCallback(() => {
      if (!engine.paused) {
        engine.announce("Inspector is only available while the stream is paused.");
        return;
      }
      const row = lastClickedRowRef.current || selectedRow
        || (engine.selectedId ? engine.getRow(engine.selectedId) : null);
      if (!row) {
        engine.announce("Click a row first, then press I to inspect it.");
        return;
      }
      setAnalyticsSnap(null);
      setInspectorRow(row);
    }, [engine, selectedRow]),
    openAnalytics: useCallback(() => {
      if (!engine.paused) {
        engine.announce("Analytics overlay is only available while the stream is paused.");
        return;
      }
      setInspectorRow(null);
      setAnalyticsSnap(tick);
    }, [engine, tick]),
  };

  // Keyboard shortcuts (delegate to shared actions)
  useEffect(() => {
    const onKey = (e) => {
      const tag = (e.target && e.target.tagName) || "";
      const inField =
        tag === "INPUT" || tag === "TEXTAREA" || e.target?.isContentEditable;

      if (e.key === "/" && !inField) {
        e.preventDefault();
        actions.focusSearch();
        return;
      }
      if (inField) {
        if (e.key === "Escape") (e.target).blur?.();
        return;
      }
      if (e.key === " " || e.code === "Space") { e.preventDefault(); actions.togglePause(); }
      else if (e.key === "Escape") actions.escape();
      else if (e.key === "e" || e.key === "E") actions.exportCsv();
      else if (e.key === "p" || e.key === "P") actions.togglePerf();
      else if (e.key === "l" || e.key === "L") actions.toggleLog();
      else if (e.key === "d" || e.key === "D") actions.openDemo();
      else if (e.key === "i" || e.key === "I") actions.openInspector();
      else if (e.key === "a" || e.key === "A") actions.openAnalytics();
      else if (e.key === "?") actions.announceShortcuts();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [actions]);

  // Auto-close inspector + analytics when stream resumes.
  useEffect(() => {
    if (engine.paused) return;
    if (inspectorRow || analyticsSnap != null) {
      setInspectorRow(null);
      setAnalyticsSnap(null);
      engine.announce("Stream resumed — exiting inspector.");
      toast("Stream resumed — exiting inspector", "info");
    }
  }, [engine, engine.paused, tick, inspectorRow, analyticsSnap]);

  const onRowSelect = useCallback((row) => {
    lastClickedRowRef.current = row;
    if (engine.paused) {
      // Paused → open the rich inspector instead of the normal drawer.
      setAnalyticsSnap(null);
      setInspectorRow(row);
      engine.setSelectedId(row?.project_id || null);
      return;
    }
    setSelectedRow(row);
    engine.setSelectedId(row?.project_id || null);
  }, [engine]);
  const onCloseDrawer = useCallback(() => {
    setSelectedRow(null);
    engine.setSelectedId(null);
  }, [engine]);
  const onCloseInspector = useCallback(() => setInspectorRow(null), []);
  const onCloseAnalytics = useCallback(() => setAnalyticsSnap(null), []);


  const p = engine.panels;

  return (
    <div className="app-root app-root-extended">
      <div className="sr-only" aria-live="polite" role="status">
        {liveMsg}
      </div>

      <header className="app-header" role="banner">
        <div className="brand">
          <span className="logo-dot" aria-hidden="true" />
          <span className="brand-name">RPA · MONITOR</span>
          <span className="brand-sub">High-Density Enterprise Stream</span>
        </div>
        <div className="header-right">
          {/* Hint buttons — keyboard shortcuts AND mouse clickable */}
          <button type="button" className="hint hint-btn" onClick={actions.focusSearch} aria-label="Focus search (shortcut: /)" title="Focus search">/</button>
          <button type="button" className={`hint hint-btn ${engine.paused ? "is-on" : ""}`} onClick={actions.togglePause} aria-label={engine.paused ? "Resume stream (shortcut: Space)" : "Pause stream (shortcut: Space)"} title={engine.paused ? "Resume" : "Pause"}>␣</button>
          <button type="button" className="hint hint-btn" onClick={actions.escape} aria-label="Clear filters or close drawer (shortcut: Esc)" title="Clear / close">esc</button>
          <button type="button" className="hint hint-btn" onClick={actions.exportCsv} aria-label="Export visible columns to CSV (shortcut: E)" title="Export CSV">E</button>
          <button type="button" className={`hint hint-btn ${showPerf ? "is-on" : ""}`} onClick={actions.togglePerf} aria-label="Toggle performance HUD (shortcut: P)" title="Perf HUD">P</button>
          <button type="button" className={`hint hint-btn ${showLog ? "is-on" : ""}`} onClick={actions.toggleLog} aria-label="Toggle announcement log (shortcut: L)" title="Announcement log">L</button>
          <button type="button" className="hint hint-btn hint-demo" onClick={actions.openDemo} aria-label="Open judge demo mode (shortcut: D)" title="Judge demo mode">🎬 Demo</button>
          {engine.paused && (
            <>
              <button type="button" className="hint hint-btn is-on" onClick={actions.openInspector} aria-label="Inspect last clicked row (shortcut: I)" title="Inspect row (I)">I</button>
              <button type="button" className="hint hint-btn is-on" onClick={actions.openAnalytics} aria-label="Open analytics overlay (shortcut: A)" title="Analytics overlay (A)">A</button>
            </>
          )}
          <SnapshotIO engine={engine} />
          <div className="ticker">
            <span className="muted">stream</span>
            <span className={`dot-live ${engine.paused ? "is-paused" : ""}`} aria-hidden="true" />
            {engine.paused ? "paused" : "live"} · tick {tick}
          </div>
        </div>
      </header>

      <Toolbar engine={engine} tick={tick} searchRef={searchRef} />
      {engine.paused && <PauseBanner engine={engine} onOpenAnalytics={actions.openAnalytics} />}
      <FilterPanel engine={engine} />
      <DateRangeFilter engine={engine} tick={tick} />
      <TimeTravel engine={engine} tick={tick} />


      {p.kpi && <KpiDashboard engine={engine} />}

      <main className="main-grid" id="main">
        {p.grid && (
          <section className={`panel grid-panel ${engine.paused ? "is-frozen" : ""}`} aria-label="Project stream grid">
            <div className="panel-title">Live Project Stream</div>
            <div className="grid-frozen-wrap">
              <VirtualGrid
                engine={engine}
                tick={tick}
                onRowSelect={onRowSelect}
                selectedId={selectedRow?.project_id}
              />
              {engine.paused && (
                <div className="grid-frozen-overlay" aria-hidden="true">
                  <div className="grid-frozen-watermark">FROZEN</div>
                  <div className="grid-frozen-sub">stream paused · buffering</div>
                </div>
              )}
            </div>
          </section>
        )}
        {(p.analytics || p.infra) && (
          <aside className="side-col" aria-label="Side panels">
            {p.analytics && <AnalyticsChart engine={engine} />}
            {p.infra && <InfraToggles engine={engine} />}
          </aside>
        )}
        {!p.kpi && !p.grid && !p.analytics && !p.infra && (
          <div className="panels-empty" role="status" aria-live="polite">
            ⊙ All panels hidden — click panel buttons in toolbar to restore
          </div>
        )}
      </main>

      {showPerf && <PerfPanel renderCount={renderCountRef.current} engine={engine} />}
      {showLog && (
        <AnnouncementLog
          engine={engine}
          onClose={() => {
            setShowLog(false);
            try { localStorage.setItem(LOG_KEY, "0"); } catch {}
          }}
        />
      )}

      <RowDrawer row={selectedRow} onClose={onCloseDrawer} />

      <Toast />

      {sharedPending && (
        <SharedPresetConfirm
          payload={sharedPending.payload}
          onApply={applyShared}
          onCancel={cancelShared}
        />
      )}

      {undoState && (
        <div className="undo-bar" role="region" aria-label="Rollback shared preset">
          <span className="undo-text">
            Applied <strong>"{undoState.name}"</strong> — rollback available
          </span>
          <button className="btn btn-primary btn-xs" onClick={rollbackShared} aria-label="Undo shared preset apply">
            ↺ Undo
          </button>
          <button
            className="btn-link"
            onClick={() => setUndoState(null)}
            aria-label="Dismiss rollback bar"
          >
            ✕
          </button>
        </div>
      )}

      {demoOpen && <DemoMode engine={engine} onClose={() => setDemoOpen(false)} />}

      {inspectorRow && engine.paused && (
        <RowInspector row={inspectorRow} onClose={onCloseInspector} />
      )}
      {analyticsSnap != null && engine.paused && (
        <AnalyticsOverlay engine={engine} snapshotTick={analyticsSnap} onClose={onCloseAnalytics} />
      )}

      <footer className="app-footer" role="contentinfo">
        <div className="foot-left">
          <span className="foot-dot" aria-hidden="true" />
          <span>RPA · MONITOR — High-Density Enterprise Stream</span>
        </div>
        <div className="foot-right">
          © {new Date().getFullYear()} RPA Monitor · All rights reserved
        </div>
      </footer>
    </div>
  );
}

