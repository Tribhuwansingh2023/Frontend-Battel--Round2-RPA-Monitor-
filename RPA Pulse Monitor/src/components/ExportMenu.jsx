import { useCallback, useEffect, useRef, useState } from "react";
import { buildAndDownloadSnapshot } from "../lib/snapshotExport.js";

const IS_MAC = typeof navigator !== "undefined" && /Mac|iPhone|iPad/i.test(navigator.platform || navigator.userAgent || "");
const SHORTCUT_LABEL = IS_MAC ? "⌘⇧E" : "Ctrl+Shift+E";

export default function ExportMenu({ engine }) {
  const [state, setState] = useState("idle"); // 'idle' | 'building' | 'done'
  const [lastCount, setLastCount] = useState(0);
  const triggerRef = useRef(null);
  const doneTimerRef = useRef(null);
  const inflightRef = useRef(false);

  const run = useCallback(() => {
    if (inflightRef.current) return;
    inflightRef.current = true;
    setState("building");
    engine.announce("Snapshot export started.");

    buildAndDownloadSnapshot(engine).then(
      ({ count, filename, sortChain, filterCount }) => {
        inflightRef.current = false;
        setLastCount(count);
        setState("done");
        engine.announce(`Snapshot exported · ${count} rows · ${filename}`);
        try {
          window.dispatchEvent(new CustomEvent("rpa:toast", {
            detail: {
              kind: "success",
              ttl: 3000,
              text:
                `✓ Snapshot exported\n` +
                `${count.toLocaleString()} rows · sorted by ${sortChain} · ${filterCount} filter${filterCount === 1 ? "" : "s"}\n` +
                `${filename}`,
            },
          }));
        } catch {}
        if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
        doneTimerRef.current = setTimeout(() => {
          doneTimerRef.current = null;
          setState("idle");
        }, 2000);
      },
      (err) => {
        inflightRef.current = false;
        setState("idle");
        engine.announce(`Snapshot export failed: ${err?.message || "unknown error"}`);
      }
    );
  }, [engine]);

  // Global Ctrl/Cmd + Shift + E shortcut.
  useEffect(() => {
    const onKey = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && (e.key === "E" || e.key === "e")) {
        e.preventDefault();
        run();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [run]);

  // Allow other UI (E hotkey, hint button, etc.) to trigger the same export.
  useEffect(() => {
    const onTrigger = () => run();
    window.addEventListener("rpa:snapshot-trigger", onTrigger);
    return () => window.removeEventListener("rpa:snapshot-trigger", onTrigger);
  }, [run]);

  useEffect(() => () => {
    if (doneTimerRef.current) clearTimeout(doneTimerRef.current);
  }, []);

  const isBuilding = state === "building";
  const isDone = state === "done";
  const label =
    isBuilding ? "⟳ BUILDING..." :
    isDone     ? `✓ EXPORTED ${lastCount.toLocaleString()} ROWS` :
                 "↓ EXPORT CSV";

  return (
    <div className="export-snapshot-wrap">
      <button
        ref={triggerRef}
        type="button"
        className={`btn btn-export-snapshot is-${state}`}
        onClick={run}
        disabled={isBuilding}
        aria-busy={isBuilding}
        aria-label="Export current filtered and sorted snapshot to CSV"
        title={`Export snapshot of the active view (${SHORTCUT_LABEL})`}
      >
        {label}
      </button>
      <kbd
        className="export-snapshot-hint"
        aria-hidden="true"
        title={`Shortcut: ${SHORTCUT_LABEL}`}
      >
        {SHORTCUT_LABEL}
      </kbd>
    </div>
  );
}
