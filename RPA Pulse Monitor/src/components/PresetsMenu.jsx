import { useEffect, useRef, useState } from "react";

function timeAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)}m`;
  if (s < 86400) return `${Math.round(s / 3600)}h`;
  return `${Math.round(s / 86400)}d`;
}

async function shareUrl(engine, name) {
  const url = engine.buildShareUrl(name);
  let ok = false;
  try {
    if (navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(url);
      ok = true;
    }
  } catch { ok = false; }
  if (!ok) {
    try {
      const ta = document.createElement("textarea");
      ta.value = url; ta.setAttribute("readonly", "");
      ta.style.position = "fixed"; ta.style.top = "-1000px";
      document.body.appendChild(ta); ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
      ok = true;
    } catch { ok = false; }
  }
  engine.announce(
    ok
      ? `Shareable URL copied for "${name || "current view"}".`
      : `Share URL ready — copy manually: ${url.slice(0, 64)}…`
  );
  if (!ok && typeof window !== "undefined") window.prompt("Copy this shareable URL:", url);
  try {
    window.dispatchEvent(new CustomEvent("rpa:toast", {
      detail: { kind: ok ? "success" : "warn", text: ok ? `Share URL copied${name ? ` — "${name}"` : ""}` : "Copy failed — use the prompt" }
    }));
  } catch {}
  return { ok, url };
}




export default function PresetsMenu({ engine }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState("");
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

  const save = () => {
    if (!name.trim()) return;
    engine.savePreset(name.trim());
    setName("");
  };

  const presets = engine.presets;

  return (
    <div className="dropdown" ref={ref}>
      <button
        className="btn"
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={`Demo presets, ${presets.length} saved`}
        title="Save / load demo presets"
      >
        ★ Presets
        {presets.length > 0 && <span className="badge">{presets.length}</span>}
      </button>
      {open && (
        <div className="dropdown-menu" role="menu" style={{ width: 300 }}>
          <div className="dropdown-head">
            <span>Demo Presets</span>
            <span style={{ color: "var(--c-muted)" }}>{presets.length}</span>
          </div>
          <div style={{ display: "flex", gap: 6, padding: 8, borderBottom: "1px solid var(--c-border)" }}>
            <input
              className="search"
              style={{ flex: 1, fontSize: 11, padding: "4px 8px" }}
              placeholder="Preset name…"
              value={name}
              onChange={(e) => setName(e.target.value)}
              onKeyDown={(e) => { if (e.key === "Enter") save(); }}
              aria-label="New preset name"
            />
            <button className="btn btn-primary" onClick={save} aria-label="Save current view as preset">
              Save
            </button>
            <button
              className="btn"
              onClick={() => shareUrl(engine, name.trim() || undefined)}
              aria-label="Copy shareable URL for the current view"
              title="Copy shareable URL for current view (no save required)"
            >
              ↗ Share
            </button>

          </div>
          <div className="dropdown-list">
            {presets.length === 0 && (
              <div className="dropdown-empty">
                No presets yet. Snapshots include filters, sort, columns, date range and pause.
              </div>
            )}
            {presets.map((p) => (
              <div key={p.name} className="preset-row">
                <button
                  className="preset-load"
                  onClick={() => engine.loadPreset(p.name)}
                  aria-label={`Load preset ${p.name}`}
                  title="Load this preset"
                >
                  <strong>{p.name}</strong>
                  <small>
                    {p.snapshot?.sortConfig?.length || 0} sort ·{" "}
                    {(p.snapshot?.visibleColumns?.length) || 0} cols ·{" "}
                    {p.snapshot?.paused ? "paused" : "live"} · {timeAgo(p.ts)} ago
                  </small>
                </button>
                <button
                  className="btn-link"
                  onClick={() => shareUrl(engine, p.name)}
                  aria-label={`Copy shareable URL for preset ${p.name}`}
                  title="Copy shareable URL"
                >
                  ↗
                </button>
                <button
                  className="btn-link"
                  onClick={() => engine.deletePreset(p.name)}
                  aria-label={`Delete preset ${p.name}`}
                  title="Delete preset"
                >
                  ✕
                </button>
              </div>
            ))}

          </div>
        </div>
      )}
    </div>
  );
}
