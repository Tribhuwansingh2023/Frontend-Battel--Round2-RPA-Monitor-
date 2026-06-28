import { useEffect, useRef, useState } from "react";
import { ALL_COLUMNS } from "../engine/StateEngine.js";

export default function ColumnChooser({ engine }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const onDoc = (e) => {
      if (ref.current && !ref.current.contains(e.target)) setOpen(false);
    };
    const onKey = (e) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDoc);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDoc);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const visibleN = engine.visibleColumns.size;
  const totalN = ALL_COLUMNS.length;

  return (
    <div className="dropdown" ref={ref}>
      <button
        className="btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`Columns chooser, ${visibleN} of ${totalN} visible`}
        title="Toggle which columns appear in grid + CSV"
      >
        ▦ Columns
        <span className="badge" aria-hidden="true">{visibleN}/{totalN}</span>
      </button>
      {open && (
        <div className="dropdown-menu" role="listbox" aria-multiselectable="true">
          <div className="dropdown-head">
            <span>Columns</span>
            <span style={{ display: "flex", gap: 8 }}>
              <button
                className="btn-link"
                onClick={() => engine.showAllColumns()}
                aria-label="Show all columns"
              >
                all
              </button>
              <button
                className="btn-link"
                onClick={() => engine.resetColumns()}
                aria-label="Reset columns to default"
              >
                reset
              </button>
            </span>
          </div>
          <div className="dropdown-list">
            {ALL_COLUMNS.map((c) => {
              const checked = engine.visibleColumns.has(c.key);
              return (
                <label
                  key={c.key}
                  className="dropdown-item"
                  role="option"
                  aria-selected={checked}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => engine.toggleColumn(c.key)}
                  />
                  <span>{c.label}</span>
                  <span style={{ marginLeft: "auto", fontSize: 9, color: "var(--c-muted)", textTransform: "uppercase" }}>
                    {c.kind}
                  </span>
                </label>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
