import { useEffect, useLayoutEffect, useRef, useState, useCallback } from "react";
import { exportViewToCsvAsync } from "../lib/csvExport.js";
import { gridPerf } from "../lib/gridPerf.js";

const ROW_HEIGHT = 34;
const OVERSCAN = 3;

const moneyFmt = (n) => {
  const v = Number(n);
  return "$" + (Number.isFinite(v) ? v : 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
};
const numFmt = (n) => {
  const v = Number(n);
  return (Number.isFinite(v) ? v : 0).toLocaleString("en-US", { maximumFractionDigits: 0 });
};
const roiFmt = (n) => {
  const v = Number(n);
  const clamped = Math.max(-9999, Math.min(99999, Number.isFinite(v) ? v : 0));
  return clamped.toFixed(2) + "%";
};
const isoDate = (s) => {
  if (!s) return "—";
  const m = String(s).match(/^(\d{4})-(\d{2})-(\d{2})/);
  return m ? `${m[1]}-${m[2]}-${m[3]}` : String(s);
};
const boolFmt = (v) => {
  const on = v === true || v === "true" || v === "True" || v === "Yes" || v === "yes" || v === "1" || v === 1;
  return { on, text: on ? "ON" : "—" };
};

function statusColor(s) {
  switch (s) {
    case "Active":
    case "Running":
      return "var(--c-green)";
    case "Failed":
      return "var(--c-red)";
    case "Planned":
    case "Pending":
      return "var(--c-amber)";
    case "Completed":
      return "var(--c-cyan)";
    default:
      return "var(--c-muted)";
  }
}

// Renders a string with <mark> spans at the given [start,end] ranges.
function highlight(text, ranges) {
  if (!ranges || !ranges.length) return text;
  const s = String(text);
  const out = [];
  let cur = 0;
  for (let i = 0; i < ranges.length; i++) {
    const [a, b] = ranges[i];
    if (a > cur) out.push(s.slice(cur, a));
    out.push(<mark key={i} className="cell-mark">{s.slice(a, b)}</mark>);
    cur = b;
  }
  if (cur < s.length) out.push(s.slice(cur));
  return <>{out}</>;
}

export default function VirtualGrid({ engine, tick, onRowSelect, selectedId }) {
  const scrollRef = useRef(null);
  const headerRef = useRef(null);
  const [height, setHeight] = useState(600);
  const [scrollTop, setScrollTop] = useState(0);
  const rafRef = useRef(0);
  const [exporting, setExporting] = useState(null); // {done,total}
  const exportTaskRef = useRef(null);
  const renderStartRef = useRef(0);
  renderStartRef.current = performance.now();



  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      for (const e of entries) setHeight(e.contentRect.height);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Measure how long this render took to commit. useLayoutEffect runs after
  // DOM mutations but before paint, so this captures React reconcile + DOM
  // write time for the grid each frame.
  const lastSliceCountRef = useRef(0);
  useLayoutEffect(() => {
    const dur = performance.now() - renderStartRef.current;
    gridPerf.recordRender(dur, lastSliceCountRef.current);
  });


  // Coalesce scroll events into one render per frame, and only re-render when
  // the visible row window actually shifts — fast wheel/trackpad bursts no
  // longer trigger a React render per pixel.
  const lastBucketRef = useRef(-1);
  const onScroll = useCallback(() => {
    const t0 = performance.now();
    if (rafRef.current) { gridPerf.recordScroll(performance.now() - t0); return; }
    rafRef.current = requestAnimationFrame(() => {
      rafRef.current = 0;
      const el = scrollRef.current;
      if (!el) return;
      if (headerRef.current && headerRef.current.scrollLeft !== el.scrollLeft) {
        headerRef.current.scrollLeft = el.scrollLeft;
      }
      const bucket = Math.floor(el.scrollTop / ROW_HEIGHT);
      if (bucket !== lastBucketRef.current) {
        lastBucketRef.current = bucket;
        setScrollTop(el.scrollTop);
      }
    });
    gridPerf.recordScroll(performance.now() - t0);
  }, []);



  // Convert shift+wheel and horizontal trackpad gestures reliably; prevent
  // page bounce at the grid edges.
  const onWheel = useCallback((e) => {
    const el = scrollRef.current;
    if (!el) return;
    // Shift+wheel → horizontal pan (some browsers don't do this on overflow:auto).
    if (e.shiftKey && e.deltaY !== 0 && e.deltaX === 0) {
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    }
  }, []);


  useEffect(() => () => {
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    if (exportTaskRef.current?.cancel) exportTaskRef.current.cancel("unmount");
  }, []);

  const columns = engine.visibleColumnDefs();
  const totalWidth = columns.reduce((a, c) => a + c.w, 0);

  const view = engine.getView();
  const totalRows = view.length;
  const totalHeight = totalRows * ROW_HEIGHT;

  const visibleCount = Math.ceil(height / ROW_HEIGHT) + OVERSCAN * 2;
  const startIdx = Math.max(0, Math.floor(scrollTop / ROW_HEIGHT) - OVERSCAN);
  const endIdx = Math.min(totalRows, startIdx + visibleCount);
  const offsetY = startIdx * ROW_HEIGHT;
  const slice = view.slice(startIdx, endIdx);
  lastSliceCountRef.current = slice.length;


  const onHeaderClick = (e, col) => {
    if (e.shiftKey) engine.addMultiSort(col);
    else engine.setSingleSort(col);
  };
  const onHeaderKey = (e, col) => {
    if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      if (e.shiftKey) engine.addMultiSort(col);
      else engine.setSingleSort(col);
    }
  };

  const renderCell = (c, row) => {
    const raw = row[c.key];
    let style = { width: c.w };
    let content;
    let extraClass = "";
    switch (c.kind) {
      case "money":
        content = moneyFmt(raw);
        extraClass = "td-num";
        break;
      case "roi": {
        const rRaw = row._roi != null ? row._roi : Number(raw);
        const r = Number.isFinite(rRaw) ? rRaw : 0;
        content = roiFmt(r);
        extraClass = "td-num";
        if (r < 0) style.color = "#ff3366";
        else if (r > 200) style.color = "#00ff88";
        else style.color = "#e2eaf5";
        break;
      }
      case "num":
        content = numFmt(raw);
        extraClass = "td-num";
        break;
      case "date":
        content = isoDate(raw);
        break;
      case "status": {
        const ranges = engine.cellHighlightRanges?.(raw, c.key) || [];
        return (
          <div key={c.key} className="grid-td" style={style}>
            <span className="status-dot" style={{ background: statusColor(raw) }} />
            {ranges.length ? highlight(raw || "—", ranges) : (raw || "—")}
          </div>
        );
      }
      case "bool": {
        const b = boolFmt(raw);
        return (
          <div key={c.key} className="grid-td" style={style}>
            <span className={b.on ? "tag-on" : "tag-off"}>{b.text}</span>
          </div>
        );
      }
      default: {
        const text = raw == null || raw === "" ? "—" : String(raw);
        const ranges = engine.cellHighlightRanges?.(text === "—" ? "" : text, c.key) || [];
        return (
          <div key={c.key} className={`grid-td ${extraClass}`} style={style} title={text}>
            {ranges.length ? highlight(text, ranges) : text}
          </div>
        );
      }
    }
    return (
      <div key={c.key} className={`grid-td ${extraClass}`} style={style} title={String(content)}>
        {content}
      </div>
    );
  };

  const totalAll = engine.rows?.size ?? 0;
  const visibleDataRows = engine.groupBy ? engine.visibleRowCount() : totalRows;
  const filteredOut = Math.max(0, totalAll - visibleDataRows);
  const pct = totalAll ? Math.round((visibleDataRows / totalAll) * 1000) / 10 : 0;
  const isFiltered = visibleDataRows !== totalAll;

  const runQuickExport = () => {
    if (exporting) return;
    const total = visibleDataRows;
    if (!total) return;
    setExporting({ done: 0, total, phase: "start" });
    engine.announce(`Quick export started — ${total.toLocaleString()} matching rows.`);
    const task = exportViewToCsvAsync(
      engine, { scope: "visible", formatted: true },
      (p) => setExporting(p),
    );
    exportTaskRef.current = task;
    task.then(({ count, filename }) => {
      if (exportTaskRef.current !== task) return;
      exportTaskRef.current = null;
      engine.announce(`Exported ${count} matching rows: ${filename}`);
      try { window.dispatchEvent(new CustomEvent("rpa:toast", { detail: { kind: "success", text: `CSV saved · ${count.toLocaleString()} rows` } })); } catch {}
      setTimeout(() => setExporting(null), 800);
    }).catch((err) => {
      if (exportTaskRef.current !== task) return;
      exportTaskRef.current = null;
      setExporting(null);
      if (!/cancel|unmount/i.test(err?.message || "")) engine.announce(`Export failed: ${err?.message || "unknown"}`);
    });
  };

  // Keyboard scrolling: PageUp/Down, Home/End, ArrowUp/Down, plus Left/Right
  // for horizontal pan. Only fires when grid scroll area itself is focused —
  // never hijacks typing in inputs or focused cells.
  const onGridKeyDown = useCallback((e) => {
    const el = scrollRef.current;
    if (!el) return;
    // Don't hijack when focus is in an input/select/textarea inside the grid.
    const tag = (e.target?.tagName || "").toLowerCase();
    if (tag === "input" || tag === "textarea" || tag === "select") return;

    const viewportRows = Math.max(1, Math.floor(el.clientHeight / ROW_HEIGHT) - 1);
    const page = viewportRows * ROW_HEIGHT;
    const max = el.scrollHeight - el.clientHeight;
    let handled = true;
    switch (e.key) {
      case "PageDown":
        el.scrollTop = Math.min(max, el.scrollTop + page); break;
      case "PageUp":
        el.scrollTop = Math.max(0, el.scrollTop - page); break;
      case "Home":
        if (e.ctrlKey || e.metaKey || e.target === el) el.scrollTop = 0;
        else handled = false;
        break;
      case "End":
        if (e.ctrlKey || e.metaKey || e.target === el) el.scrollTop = max;
        else handled = false;
        break;
      case "ArrowDown":
        if (e.target === el) el.scrollTop = Math.min(max, el.scrollTop + ROW_HEIGHT);
        else handled = false;
        break;
      case "ArrowUp":
        if (e.target === el) el.scrollTop = Math.max(0, el.scrollTop - ROW_HEIGHT);
        else handled = false;
        break;
      case "ArrowLeft":
        if (e.target === el) el.scrollLeft = Math.max(0, el.scrollLeft - 80);
        else handled = false;
        break;
      case "ArrowRight":
        if (e.target === el) el.scrollLeft = Math.min(el.scrollWidth, el.scrollLeft + 80);
        else handled = false;
        break;
      default:
        handled = false;
    }
    if (handled) e.preventDefault();
  }, []);


  return (
    <div className="grid-wrap" role="region" aria-label="Live RPA project grid">
      <div className="grid-counts" role="status" aria-live="polite" aria-atomic="true">
        <span className="gc-item">
          <span className="gc-label">Total</span>
          <span className="gc-value gc-total">{totalAll.toLocaleString()}</span>
        </span>
        <span className="gc-sep" aria-hidden="true">›</span>
        <span className="gc-item">
          <span className="gc-label">Visible</span>
          <span className={`gc-value ${isFiltered ? "gc-filtered" : "gc-match"}`}>
            {visibleDataRows.toLocaleString()}
          </span>
          <span className="gc-pct">({pct}%)</span>
        </span>
        {isFiltered && (
          <>
            <span className="gc-sep" aria-hidden="true">·</span>
            <span className="gc-item">
              <span className="gc-label">Hidden</span>
              <span className="gc-value gc-hidden">{filteredOut.toLocaleString()}</span>
            </span>
          </>
        )}
        {engine.groupBy && (
          <>
            <span className="gc-sep" aria-hidden="true">·</span>
            <span className="gc-item">
              <span className="gc-label">Grouped</span>
              <span className="gc-value gc-match">{engine.groupBy}</span>
              <button
                type="button"
                className="gc-mini"
                onClick={() => engine.setGroupBy(null)}
                aria-label="Clear grouping"
                title="Clear grouping"
              >×</button>
            </span>
          </>
        )}
        <span className="gc-spacer" />
        <button
          type="button"
          className="gc-export"
          onClick={runQuickExport}
          disabled={!!exporting || !visibleDataRows}
          aria-label="Download matching rows as CSV"
          title="Download all matching rows (visible columns, formatted)"
        >
          {exporting
            ? `⤓ ${Math.round((exporting.done / Math.max(exporting.total, 1)) * 100)}%`
            : `⤓ Export matches (${visibleDataRows.toLocaleString()})`}
        </button>
        <span className="gc-item gc-tick" title="Batch tick counter">
          <span className="gc-label">Tick</span>
          <span className="gc-value">{tick}</span>
        </span>
      </div>

      <div
        ref={headerRef}
        className="grid-header"
        style={{ width: "100%" }}
        role="row"
      >
        <div style={{ display: "flex", width: totalWidth }}>
          {columns.map((c) => {
            const info = engine.sortInfo(c.key);
            const sortAria = info ? (info.dir === "asc" ? "ascending" : "descending") : "none";
            return (
              <div
                key={c.key}
                className="grid-th"
                style={{ width: c.w }}
                onClick={(e) => onHeaderClick(e, c.key)}
                onKeyDown={(e) => onHeaderKey(e, c.key)}
                role="columnheader"
                aria-sort={sortAria}
                tabIndex={0}
                title="Click to sort. Shift+Click to multi-sort."
              >
                <span>{c.label}</span>
                {info && (
                  <span className="sort-mark" aria-hidden="true">
                    {info.dir === "asc" ? "▲" : "▼"}
                    <sup>{info.priority}</sup>
                  </span>
                )}
              </div>
            );
          })}
        </div>
      </div>
      <div
        ref={scrollRef}
        className="grid-scroll"
        onScroll={onScroll}
        onWheel={onWheel}
        onKeyDown={onGridKeyDown}
        style={{ willChange: "transform" }}
        role="rowgroup"
        aria-rowcount={totalRows}
        aria-label="Scrollable rows. Use PageUp, PageDown, Home, End, and arrow keys to navigate."
        tabIndex={0}
      >

        {totalRows === 0 ? (
          (engine.rows?.size ?? 0) === 0 ? (
            <div className="grid-empty-state" role="status" aria-live="polite">
              <div className="ges-spinner" aria-hidden="true" />
              <div className="ges-title">Loading live stream…</div>
              <div className="ges-sub">
                Connecting to the RPA data feed. Rows will appear here as soon as the first batch arrives.
              </div>
            </div>
          ) : (
            <div className="grid-empty-state" role="status" aria-live="polite">
              <div className="ges-icon" aria-hidden="true">⊘</div>
              <div className="ges-title">No matching rows</div>
              <div className="ges-sub">
                {(engine.rows?.size ?? 0).toLocaleString()} rows in memory, but none match the current search or filters.
              </div>
              <button
                type="button"
                onClick={() => { engine.clearAllFilters?.(); engine.setSearch?.(""); }}
              >
                Clear filters & search
              </button>
            </div>
          )
        ) : (
          <div style={{ height: totalHeight, position: "relative", width: totalWidth }}>
            <div style={{ position: "absolute", top: offsetY, left: 0, right: 0 }}>
              {slice.map((row, idx) => {
                if (row.__group) {
                  return (
                    <div
                      key={`g:${row.field}:${row.key}:${startIdx + idx}`}
                      className="grid-group-header"
                      style={{ height: ROW_HEIGHT, width: totalWidth }}
                      role="row"
                      aria-label={`Group ${row.key}, ${row.count} rows`}
                    >
                      <span className="ggh-caret" aria-hidden="true">▾</span>
                      <span className="ggh-field">{row.field}</span>
                      <span className="ggh-key">{row.key}</span>
                      <span className="ggh-count">{row.count.toLocaleString()} rows</span>
                    </div>
                  );
                }
                const alertInfo = engine.alerts.get(row.project_id);
                const flashClass = alertInfo
                  ? alertInfo.kind === "fail"
                    ? "flash-alert"
                    : alertInfo.kind === "good"
                      ? "flash-good"
                      : "flash-warn"
                  : "";
                const isFailed = row.project_status === "Failed";
                const isWarn = row.roi_percent < 0;
                const isSel = selectedId === row.project_id;
                return (
                  <div
                    key={row.project_id}
                    className={`grid-row ${flashClass} ${isFailed ? "row-failed" : ""} ${isWarn && !isFailed ? "row-warn" : ""} ${isSel ? "row-selected" : ""}`}
                    style={{ height: ROW_HEIGHT, width: totalWidth }}
                    role="row"
                    tabIndex={0}
                    aria-selected={isSel}
                    onClick={() => onRowSelect && onRowSelect(row)}
                    onKeyDown={(e) => {
                      if ((e.key === "Enter" || e.key === " ") && onRowSelect) {
                        e.preventDefault();
                        onRowSelect(row);
                      }
                    }}
                  >
                    {columns.map((c) => renderCell(c, row))}
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </div>
      <div className="grid-footer">
        <span>{visibleDataRows.toLocaleString()} rows</span>
        <span>· rendering {slice.length} DOM nodes</span>
        <span>· {columns.length} cols</span>
        {engine.groupBy && <span>· grouped by {engine.groupBy}</span>}
        <span>· tick {tick}</span>
      </div>
    </div>
  );
}
