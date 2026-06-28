// CSV export — Web Worker pipeline with progress callbacks.
// Falls back to a synchronous main-thread path if Worker is unavailable.
import { ALL_COLUMNS } from "../engine/StateEngine.js";

function buildFilename(scope, formatted, count) {
  const ts = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
  const tag = `${scope}-${formatted ? "fmt" : "raw"}`;
  return `rpa_export_${count}rows_${tag}_${ts}.csv`;
}

function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1500);
}

function pickCols(engine, scope) {
  const defs = scope === "all" ? ALL_COLUMNS : engine.visibleColumnDefs();
  return defs.map((c) => ({ key: c.key, label: c.label, kind: c.kind }));
}

/**
 * Non-blocking CSV export via Web Worker.
 *   onProgress({ done, total, phase })
 * Resolves with { count, filename }. Rejects on worker error.
 */
export function exportViewToCsvAsync(engine, opts = {}, onProgress) {
  const scope = opts.scope === "all" ? "all" : "visible";
  const formatted = !!opts.formatted;
  const cols = pickCols(engine, scope);
  const rows = (typeof engine.getViewRows === "function" ? engine.getViewRows() : engine.getView())
    .filter((r) => !r.__group);
  const total = rows.length;


  onProgress?.({ done: 0, total, phase: "start" });

  if (typeof Worker === "undefined") {
    // Fallback (should not happen in browser): chunked main-thread build.
    const p = new Promise((resolve) => {
      const filename = buildFilename(scope, formatted, total);
      const lines = [cols.map((c) => c.label).join(",")];
      for (let i = 0; i < rows.length; i++) {
        const r = rows[i]; const out = new Array(cols.length);
        for (let k = 0; k < cols.length; k++) out[k] = String(r[cols[k].key] ?? "");
        lines.push(out.join(","));
      }
      const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8" });
      downloadBlob(blob, filename);
      onProgress?.({ done: total, total, phase: "done" });
      resolve({ count: total, filename });
    });
    p.cancel = () => {};
    return p;
  }

  let settled = false;
  let workerRef = null;
  let rejectRef = null;
  const p = new Promise((resolve, reject) => {
    rejectRef = reject;
    let worker;
    try {
      worker = new Worker("/csvExportWorker.js");
    } catch (err) {
      settled = true;
      reject(err);
      return;
    }
    workerRef = worker;
    worker.onerror = (e) => {
      if (settled) return;
      settled = true;
      try { worker.terminate(); } catch {}
      reject(e.error || new Error(e.message || "worker error"));
    };
    worker.onmessage = (e) => {
      const m = e.data || {};
      if (m.type === "progress") {
        if (settled) return;
        onProgress?.({ done: m.done, total: m.total, phase: "encoding" });
      } else if (m.type === "done") {
        if (settled) return;
        settled = true;
        const filename = buildFilename(scope, formatted, m.total);
        downloadBlob(m.blob, filename);
        onProgress?.({ done: m.total, total: m.total, phase: "done" });
        worker.terminate();
        resolve({ count: m.total, filename });
      }
    };
    worker.postMessage({ rows, cols, formatted });
  });
  // Immediate worker termination + progress reset. Safe to call multiple times.
  p.cancel = (reason) => {
    if (settled) return;
    settled = true;
    try { workerRef && workerRef.terminate(); } catch {}
    onProgress?.({ done: 0, total, phase: "cancelled" });
    rejectRef && rejectRef(new Error(reason || "cancelled"));
  };
  return p;
}



// Legacy sync helper kept for keyboard "E" shortcut convenience.
export function exportViewToCsv(engine, opts = {}) {
  // Trigger the async pipeline but return an estimate immediately for the
  // keyboard announcement; the worker downloads when ready.
  const rows = (typeof engine.getViewRows === "function" ? engine.getViewRows() : engine.getView()).filter((r) => !r.__group);
  const scope = opts.scope === "all" ? "all" : "visible";
  exportViewToCsvAsync(engine, opts);
  return { count: rows.length, filename: `rpa_export_${rows.length}rows_${scope}.csv` };
}
