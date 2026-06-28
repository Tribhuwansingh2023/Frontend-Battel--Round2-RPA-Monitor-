import { useEffect, useRef, useState } from "react";

const SHORTCUTS = [
  { keys: ["/"], desc: "Focus fuzzy search input" },
  { keys: ["Space"], desc: "Pause / resume the live stream" },
  { keys: ["Esc"], desc: "Close drawer · clear filters" },
  { keys: ["E"], desc: "Export visible columns (formatted CSV)" },
  { keys: ["Ctrl", "Shift", "E"], desc: "Export filtered snapshot as CSV (⌘⇧E on Mac)" },
  { keys: ["P"], desc: "Toggle FPS / performance panel" },
  { keys: ["L"], desc: "Toggle live announcement log" },
  { keys: ["?"], desc: "Announce this shortcut list" },
];

export default function ShortcutsLegend() {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => { if (ref.current && !ref.current.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === "Escape") setOpen(false); };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <div className="dropdown" ref={ref}>
      <button
        className="btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label="Show keyboard shortcuts"
        title="Keyboard shortcuts (?)"
      >
        ⌘ Shortcuts
      </button>
      {open && (
        <div className="dropdown-menu" role="dialog" aria-label="Keyboard shortcut legend" style={{ width: 280 }}>
          <div className="dropdown-head">
            <span>Keyboard Shortcuts</span>
            <span style={{ color: "var(--c-muted)" }}>demo-ready</span>
          </div>
          <ul className="shortcut-list">
            {SHORTCUTS.map((s) => (
              <li key={s.keys.join("+")} className="shortcut-row">
                <span className="shortcut-keys">
                  {s.keys.map((k) => (
                    <kbd key={k} className="kbd">{k}</kbd>
                  ))}
                </span>
                <span className="shortcut-desc">{s.desc}</span>
              </li>
            ))}
          </ul>
          <div className="shortcut-foot">
            Shortcuts are disabled while typing in an input.
          </div>
        </div>
      )}
    </div>
  );
}
