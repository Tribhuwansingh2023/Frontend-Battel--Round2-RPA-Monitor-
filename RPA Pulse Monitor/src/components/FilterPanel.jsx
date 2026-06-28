import { useEffect, useRef, useState } from "react";
import { CATEGORICAL_FIELDS } from "../engine/StateEngine.js";

const LABELS = {
  project_status: "Status",
  automation_type: "Type",
  department: "Department",
  industry: "Industry",
  country: "Country",
  ai_enabled: "AI",
  cloud_deployment: "Cloud",
};

function FilterDropdown({ field, label, engine }) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const ref = useRef(null);
  const selected = engine.filters[field];
  const options = engine.categoricalValues(field);
  const filtered = q
    ? options.filter((o) => o.toLowerCase().includes(q.toLowerCase()))
    : options;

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
        className={`btn ${selected.size ? "btn-primary" : ""}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-label={`${label} filter, ${selected.size} of ${options.length} selected`}
      >
        {label}
        {selected.size > 0 && <span className="badge">{selected.size}</span>}
      </button>
      {open && (
        <div className="dropdown-menu" role="listbox" aria-multiselectable="true" style={{ width: 260 }}>
          <div className="dropdown-head">
            <span>{label}</span>
            <span style={{ display: "flex", gap: 8 }}>
              <button
                className="btn-link"
                onClick={() => engine.setFilterValues(field, options)}
                aria-label={`Select all ${label}`}
              >
                all
              </button>
              <button
                className="btn-link"
                onClick={() => engine.clearFilter(field)}
                aria-label={`Clear ${label}`}
              >
                clear
              </button>
            </span>
          </div>
          <div style={{ padding: "6px 8px", borderBottom: "1px solid var(--c-border)" }}>
            <input
              className="search"
              style={{ width: "100%", fontSize: 11, padding: "4px 8px" }}
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder={`Search ${options.length} values…`}
              aria-label={`Search ${label} values`}
            />
          </div>
          <div className="dropdown-list">
            {filtered.length === 0 && <div className="dropdown-empty">no matches</div>}
            {filtered.map((opt) => (
              <label key={opt} className="dropdown-item" role="option" aria-selected={selected.has(opt)}>
                <input
                  type="checkbox"
                  checked={selected.has(opt)}
                  onChange={() => engine.toggleFilter(field, opt)}
                />
                <span>{opt}</span>
              </label>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

export default function FilterPanel({ engine }) {
  const active = engine.activeFilterCount();
  return (
    <div className="filter-bar" role="region" aria-label="Multi-select filters">
      <span className="filter-bar-label">
        <span className="dot-live" aria-hidden="true" /> Filters
        {active > 0 && <span className="badge badge-amber" style={{ marginLeft: 6 }}>{active}</span>}
      </span>
      {CATEGORICAL_FIELDS.map((f) => (
        <FilterDropdown key={f} field={f} label={LABELS[f] || f} engine={engine} />
      ))}
      <button
        className="btn"
        onClick={() => engine.clearAllFilters()}
        aria-label="Clear all filters"
        title="Clear every filter, search, and date range"
      >
        ✕ Clear all
      </button>
    </div>
  );
}
