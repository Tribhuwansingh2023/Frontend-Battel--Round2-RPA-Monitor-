import { useRef } from "react";
import { toast } from "./Toast.jsx";

// Save / load full UI snapshot (filters + sort + columns + presets + rules +
// panels + selection) to a JSON file so judges can hand the demo machine
// over and resume identical state instantly.
export default function SnapshotIO({ engine }) {
  const fileRef = useRef(null);

  const onExport = () => {
    const snap = engine.exportFullSnapshot();
    const blob = new Blob([JSON.stringify(snap, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
    a.href = url;
    a.download = `rpa-snapshot-${stamp}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 4000);
    engine.announce("Snapshot exported to JSON file.");
    toast("Snapshot saved to JSON file.", "success");
  };

  const onPickFile = () => fileRef.current?.click();
  const onFile = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const obj = JSON.parse(text);
      const ok = engine.importFullSnapshot(obj);
      toast(
        ok ? `Snapshot loaded — "${file.name}"` : "Invalid snapshot file.",
        ok ? "success" : "warn"
      );
    } catch (err) {
      toast(`Snapshot import failed: ${err.message || "parse error"}`, "warn");
    }
  };

  return (
    <div className="snapshot-io" role="group" aria-label="Snapshot export and import">
      <button
        className="btn"
        onClick={onExport}
        aria-label="Export full UI snapshot to a JSON file"
        title="Download presets + filters + rules + columns as JSON"
      >
        ⬇ Snapshot
      </button>
      <button
        className="btn"
        onClick={onPickFile}
        aria-label="Import a snapshot JSON file"
        title="Load presets + filters + rules + columns from JSON"
      >
        ⬆ Load
      </button>
      <input
        ref={fileRef}
        type="file"
        accept="application/json,.json"
        onChange={onFile}
        style={{ display: "none" }}
        aria-hidden="true"
        tabIndex={-1}
      />
    </div>
  );
}
