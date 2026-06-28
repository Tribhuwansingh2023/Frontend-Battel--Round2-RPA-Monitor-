import { useEffect, useRef, useState, useMemo } from "react";
import ExportMenu from "./ExportMenu.jsx";
import ColumnChooser from "./ColumnChooser.jsx";
import PresetsMenu from "./PresetsMenu.jsx";
import AlertRules from "./AlertRules.jsx";
import AlertRuleTester from "./AlertRuleTester.jsx";
import ShortcutsLegend from "./ShortcutsLegend.jsx";
import { GROUPABLE_FIELDS } from "../engine/StateEngine.js";

const EXAMPLES = [
  { q: 'status:Failed', desc: 'Only failed projects' },
  { q: 'roi:>200', desc: 'High-ROI rows' },
  { q: 'roi:<0 -status:Completed', desc: 'Losing & not done' },
  { q: 'budget:1000000..5000000', desc: 'Budget range' },
  { q: 'country:India ai:yes', desc: 'India + AI enabled' },
  { q: '"customer service" partner:Tata', desc: 'Phrase + field' },
  { q: '/RPA-\\d{4}/', desc: 'Regex on any field' },
];

export default function Toolbar({ engine, tick, searchRef }) {
  const [query, setQuery] = useState(engine.search || "");
  useEffect(() => {
    if (engine.search !== query) setQuery(engine.search || "");
  }, [engine.search, tick]);
  const [caret, setCaret] = useState(0);
  const [open, setOpen] = useState(false);            // history/named-saves popover
  const [helpOpen, setHelpOpen] = useState(false);
  const [acOpen, setAcOpen] = useState(false);        // autocomplete popover
  const [acIdx, setAcIdx] = useState(0);
  const [saveName, setSaveName] = useState("");
  const localRef = useRef(null);
  const wrapRef = useRef(null);
  const refToUse = searchRef || localRef;

  const updateCaret = () => {
    const el = refToUse.current;
    if (el) setCaret(el.selectionStart || 0);
  };

  const onSearch = (v) => {
    setQuery(v);
    engine.setSearch(v);
    setAcIdx(0);
    setAcOpen(true);
    requestAnimationFrame(updateCaret);
  };
  const clearSearch = () => {
    setQuery("");
    engine.setSearch("");
    setAcOpen(false);
    refToUse.current?.focus();
  };
  const commitHistory = () => engine.commitSearchHistory();
  const pickHistory = (q) => { setQuery(q); engine.setSearch(q); setOpen(false); setAcOpen(false); refToUse.current?.focus(); };

  useEffect(() => {
    const onDoc = (e) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target)) {
        setOpen(false); setHelpOpen(false); setAcOpen(false);
      }
    };
    document.addEventListener("mousedown", onDoc);
    return () => document.removeEventListener("mousedown", onDoc);
  }, []);

  const suggestions = useMemo(() => {
    if (!acOpen) return null;
    try { return engine.getSearchSuggestions(query, caret); }
    catch { return null; }
  }, [acOpen, query, caret, engine, tick]);

  const applySuggestion = (item) => {
    if (!item || !suggestions) return;
    const { start, end } = suggestions;
    const before = query.slice(0, start);
    const after = query.slice(end);
    const sep = item.kind === "field" ? "" : " ";
    const next = before + item.insert + sep + after;
    const caretPos = (before + item.insert + sep).length;
    setQuery(next);
    engine.setSearch(next);
    setAcOpen(item.kind === "field"); // re-open to suggest values after picking a field
    setAcIdx(0);
    requestAnimationFrame(() => {
      const el = refToUse.current;
      if (el) { el.focus(); el.setSelectionRange(caretPos, caretPos); setCaret(caretPos); }
    });
  };

  const queued = engine.queuedCount();
  const total = engine.rows.size;
  const matches = query.trim() ? engine.visibleRowCount() : total;
  const tokens = engine.searchTokenCount();
  const errors = engine.searchErrors();
  const history = engine.searchHistory || [];
  const named = engine.savedSearches || [];

  const saveCurrent = () => {
    const n = saveName.trim();
    if (!n || !query.trim()) return;
    engine.saveNamedSearch(n, query);
    setSaveName("");
  };

  return (
    <div className="toolbar" role="toolbar" aria-label="Stream controls">
      <div className="search-wrap" ref={wrapRef}>
        <span className="search-icon" aria-hidden="true">⌕</span>
        <input
          ref={refToUse}
          className={`search ${errors.length ? "search-error" : ""}`}
          placeholder='Search — try  status:Failed  roi:>100  "exact phrase"  /regex/'
          value={query}
          onChange={(e) => onSearch(e.target.value)}
          onFocus={() => { setOpen(true); setAcOpen(true); updateCaret(); }}
          onClick={updateCaret}
          onKeyUp={(e) => { if (!["ArrowDown","ArrowUp","Enter","Escape"].includes(e.key)) updateCaret(); }}
          onKeyDown={(e) => {
            const items = suggestions?.items || [];
            if (acOpen && items.length) {
              if (e.key === "ArrowDown") { e.preventDefault(); setAcIdx((i) => (i + 1) % items.length); return; }
              if (e.key === "ArrowUp")   { e.preventDefault(); setAcIdx((i) => (i - 1 + items.length) % items.length); return; }
              if (e.key === "Tab")       { e.preventDefault(); applySuggestion(items[acIdx]); return; }
              if (e.key === "Enter" && (e.metaKey || e.ctrlKey || e.altKey)) {
                e.preventDefault(); applySuggestion(items[acIdx]); return;
              }
            }
            if (e.key === "Enter") { commitHistory(); setOpen(false); setAcOpen(false); }
            if (e.key === "Escape") {
              if (acOpen) { e.stopPropagation(); setAcOpen(false); return; }
              if (query) { e.stopPropagation(); clearSearch(); }
            }
            if (e.key === "ArrowDown" && !acOpen && history.length) { e.preventDefault(); setOpen(true); }
          }}
          aria-label="Advanced search: keywords, field:value, comparisons, phrases, /regex/"
          aria-expanded={open || acOpen}
          aria-haspopup="listbox"
          aria-autocomplete="list"
          spellCheck="false"
          autoComplete="off"
        />
        {tokens > 0 && (
          <span className="search-token-pill" title={`${tokens} active token${tokens === 1 ? "" : "s"}`}>
            {tokens}t
          </span>
        )}
        {query && (
          <span className="search-count" aria-live="polite">
            {total.toLocaleString()} → {matches.toLocaleString()}
          </span>
        )}
        {query && (
          <button
            type="button"
            className="search-clear"
            onClick={clearSearch}
            aria-label="Clear search"
            title="Clear (Esc)"
          >×</button>
        )}
        <button
          type="button"
          className="search-help-btn"
          onClick={() => { setHelpOpen((v) => !v); setOpen(false); setAcOpen(false); }}
          aria-label="Search syntax help"
          title="Syntax help"
        >?</button>

        {errors.length > 0 && (
          <div className="search-errors" role="alert">{errors.join(" · ")}</div>
        )}

        {acOpen && suggestions && suggestions.items.length > 0 && (
          <div className="search-pop search-ac" role="listbox" aria-label="Search suggestions">
            <div className="sp-head">
              <span>
                {suggestions.kind === "field" ? "Fields" :
                 suggestions.kind === "num"   ? "Numeric operators" :
                 suggestions.kind === "bool"  ? "Boolean values" : "Suggested values"}
              </span>
              <span className="sp-hint">↑↓ navigate · Tab to insert · Esc to dismiss</span>
            </div>
            {suggestions.items.map((it, i) => (
              <button
                key={it.insert + i}
                type="button"
                role="option"
                aria-selected={i === acIdx}
                className={`sp-ac-row ${i === acIdx ? "is-active" : ""}`}
                onMouseEnter={() => setAcIdx(i)}
                onClick={() => applySuggestion(it)}
              >
                <code className="sp-ac-label">{it.label}</code>
                <span className="sp-ac-desc">{it.desc}</span>
                <span className={`sp-ac-kind k-${it.kind}`}>{it.kind}</span>
              </button>
            ))}
          </div>
        )}

        {open && !acOpen && (history.length > 0 || named.length > 0 || !query) && (
          <div className="search-pop" role="listbox" aria-label="Saved and recent searches">
            <div className="sp-head">
              <span>Saved searches</span>
              <span style={{ color: "var(--c-muted)" }}>{named.length}</span>
            </div>
            <div className="sp-save">
              <input
                className="search"
                style={{ flex: 1, fontSize: 11, padding: "4px 8px" }}
                placeholder={query.trim() ? "Name this search…" : "Type a query first…"}
                value={saveName}
                onChange={(e) => setSaveName(e.target.value)}
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); saveCurrent(); } e.stopPropagation(); }}
                aria-label="Name for saved search"
                disabled={!query.trim()}
              />
              <button
                type="button"
                className="btn btn-primary btn-xs"
                onClick={saveCurrent}
                disabled={!saveName.trim() || !query.trim()}
                aria-label="Save current search with a name"
              >Save</button>
            </div>
            {named.length === 0 && (
              <div className="sp-empty">No saved searches yet. Type a query, name it, hit Save.</div>
            )}
            {named.map((s) => (
              <div key={s.name} className="sp-row">
                <button type="button" className="sp-pick" onClick={() => pickHistory(s.q)} title={s.q}>
                  <span className="sp-icon">★</span>
                  <strong style={{ marginRight: 6 }}>{s.name}</strong>
                  <code style={{ color: "var(--c-muted)" }}>{s.q}</code>
                </button>
                <button
                  type="button"
                  className="sp-x"
                  aria-label={`Delete saved search ${s.name}`}
                  onClick={() => engine.deleteNamedSearch(s.name)}
                >×</button>
              </div>
            ))}

            <div className="sp-head">
              <span>Recent searches</span>
              {history.length > 0 && (
                <button type="button" className="sp-mini" onClick={() => engine.clearSearchHistory()}>Clear all</button>
              )}
            </div>
            {history.length === 0 ? (
              <div className="sp-empty">No recent searches yet — press Enter to save.</div>
            ) : (
              history.map((h) => (
                <div key={h} className="sp-row" role="option">
                  <button type="button" className="sp-pick" onClick={() => pickHistory(h)}>
                    <span className="sp-icon">↺</span><code>{h}</code>
                  </button>
                  <button
                    type="button"
                    className="sp-x"
                    aria-label={`Remove "${h}"`}
                    onClick={() => engine.removeSearchHistory(h)}
                  >×</button>
                </div>
              ))
            )}
          </div>
        )}

        {helpOpen && (
          <div className="search-pop search-help" role="dialog" aria-label="Search syntax">
            <div className="sp-head"><span>Query syntax</span></div>
            <ul className="sh-list">
              <li><code>word</code> — fuzzy across name, company, partner, country, status…</li>
              <li><code>"exact phrase"</code> — quoted substring match</li>
              <li><code>-term</code> / <code>!term</code> — exclude</li>
              <li><code>status:Failed</code> · <code>country:India</code> — field-scoped</li>
              <li><code>roi:&gt;100</code> · <code>budget:&lt;=500000</code> · <code>roi:10..50</code></li>
              <li><code>ai:yes</code> · <code>cloud:no</code> — booleans</li>
              <li><code>/RPA-\d+/i</code> — regex (add <code>field:</code> to scope)</li>
            </ul>
            <div className="sp-head"><span>Examples</span></div>
            <div className="sh-examples">
              {EXAMPLES.map((ex) => (
                <button key={ex.q} type="button" className="sh-ex" onClick={() => pickHistory(ex.q)}>
                  <code>{ex.q}</code><span>{ex.desc}</span>
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      <label className="group-select" title="Group visible matches">
        <span className="gs-label">Group</span>
        <select
          value={engine.groupBy || ""}
          onChange={(e) => engine.setGroupBy(e.target.value || null)}
          aria-label="Group visible matches by field"
        >
          <option value="">— none —</option>
          {GROUPABLE_FIELDS.map((f) => (
            <option key={f.key} value={f.key}>{f.label}</option>
          ))}
        </select>
      </label>

      <ColumnChooser engine={engine} />
      <PresetsMenu engine={engine} />
      <AlertRules engine={engine} />
      <AlertRuleTester engine={engine} tick={tick} />
      <ShortcutsLegend />
      <div className="panel-toggles" role="group" aria-label="Panel visibility">
        {[
          { k: "kpi", label: "KPI" },
          { k: "grid", label: "Grid" },
          { k: "analytics", label: "Chart" },
          { k: "infra", label: "Infra" },
          { k: "perf", label: "Perf" },
        ].map((it) => {
          const on = !!engine.panels[it.k];
          return (
            <button
              key={it.k}
              type="button"
              className={`panel-chip ${on ? "is-on" : "is-off"}`}
              aria-pressed={on}
              aria-label={`${on ? "Hide" : "Show"} ${it.label} panel`}
              title={`${on ? "Hide" : "Show"} ${it.label} panel`}
              onClick={() => engine.togglePanel(it.k)}
            >
              <span className="chip-dot" aria-hidden="true" />
              {it.label}
            </button>
          );
        })}
      </div>
      <div className="spacer" />
      <ExportMenu engine={engine} />

      <button
        className={`btn ${engine.paused ? "btn-resume" : "btn-pause"}`}
        onClick={() => (engine.paused ? engine.resume() : engine.pause())}
        aria-label={engine.paused ? "Resume stream" : "Pause stream"}
        aria-pressed={engine.paused}
        title="Pause / resume (Space)"
      >
        {engine.paused && <span className="pulse-dot" aria-hidden="true" />}
        {engine.paused ? "▶ RESUME" : "❚❚ Pause"}
        {engine.paused && queued > 0 && (
          <span className="badge badge-amber" aria-label={`${queued} rows queued`}>{queued.toLocaleString()}</span>
        )}
      </button>
      <span className="tick-led" aria-hidden="true" title="Stream tick">●</span>
    </div>
  );
}
