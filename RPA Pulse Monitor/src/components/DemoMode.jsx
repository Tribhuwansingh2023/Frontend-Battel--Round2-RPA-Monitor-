import { useEffect, useMemo, useState } from "react";

// Guided walkthrough for hackathon judging: highlights each major panel in
// sequence with an on-screen checklist and the keyboard hint for the
// shortcut that demos the same feature. All controls are mouse-clickable so
// the user never needs to remember a key.
const STEPS = [
  {
    id: "header",
    title: "Live header & shortcut HUD",
    desc: "Stream stays live at 60fps. Every kbd hint is a real button — clicking it does what the key does.",
    sel: ".app-header",
    hint: "?",
  },
  {
    id: "toolbar",
    title: "Toolbar · presets, alerts, share",
    desc: "Named presets, alert rule tester, snapshot import/export, shareable URLs.",
    sel: ".app-toolbar, .toolbar",
    hint: "/",
  },
  {
    id: "filters",
    title: "Multi-select filter panel",
    desc: "Seven categorical fields with searchable checklists and quick clear.",
    sel: ".filter-panel",
    hint: "esc",
  },
  {
    id: "date",
    title: "Date range + presets",
    desc: "Dual-thumb range slider plus 7/30/90-day quick filters.",
    sel: ".date-range, .daterange",
    hint: null,
  },
  {
    id: "kpi",
    title: "Live KPI strip",
    desc: "Incremental KPI math — never rescans 50k rows.",
    sel: ".kpi-dashboard, .kpi-strip",
    hint: null,
  },
  {
    id: "grid",
    title: "Virtualized grid · 50k+ rows",
    desc: "Custom row recycling, no external grid library. Click any row for the detail drawer.",
    sel: ".grid-panel",
    hint: null,
  },
  {
    id: "perf",
    title: "Live perf HUD",
    desc: "FPS, frame ms, render count, batch rate, queue size, batch processing time.",
    sel: ".perf-panel",
    hint: "P",
  },
  {
    id: "timetravel",
    title: "Time-travel playback",
    desc: "Rewind the last 120 seconds of stream metrics and replay at 1×–8×.",
    sel: ".tt-panel",
    hint: null,
  },
];

function getRect(sel) {
  if (!sel) return null;
  const el = document.querySelector(sel.split(",")[0].trim()) ||
             document.querySelector(sel);
  if (!el) return null;
  const r = el.getBoundingClientRect();
  return { top: r.top, left: r.left, width: r.width, height: r.height };
}

export default function DemoMode({ engine, onClose }) {
  const [idx, setIdx] = useState(0);
  const [done, setDone] = useState(() => new Set());
  const [rect, setRect] = useState(null);
  const step = STEPS[idx];

  useEffect(() => {
    const update = () => setRect(getRect(step.sel));
    update();
    const id = setInterval(update, 250);
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      clearInterval(id);
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [step.sel]);

  useEffect(() => {
    const onKey = (e) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); }
      else if (e.key === "ArrowRight" || e.key === "Enter") { e.preventDefault(); next(); }
      else if (e.key === "ArrowLeft") { e.preventDefault(); prev(); }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  });

  const markDone = () => setDone((s) => new Set(s).add(step.id));
  const next = () => {
    markDone();
    if (idx < STEPS.length - 1) {
      setIdx(idx + 1);
      engine.announce(`Demo step ${idx + 2} of ${STEPS.length}: ${STEPS[idx + 1].title}.`);
    } else {
      onClose();
      engine.announce("Demo walkthrough complete.");
    }
  };
  const prev = () => { if (idx > 0) setIdx(idx - 1); };
  const jump = (i) => { setIdx(i); engine.announce(`Demo step ${i + 1}: ${STEPS[i].title}.`); };

  // Position the tip card near the spotlight without going off-screen
  const card = useMemo(() => {
    if (!rect) return { top: 80, left: 24 };
    const W = window.innerWidth, H = window.innerHeight;
    const cardW = 340, cardH = 240;
    let left = rect.left + rect.width + 16;
    if (left + cardW > W - 12) left = Math.max(12, rect.left - cardW - 16);
    if (left < 12) left = 12;
    let top = rect.top;
    if (top + cardH > H - 12) top = Math.max(12, H - cardH - 12);
    return { top, left };
  }, [rect]);

  return (
    <div className="demo-mode" role="dialog" aria-modal="false" aria-label="Judge demo walkthrough">
      <div className="demo-veil" onClick={onClose} aria-hidden="true" />
      {rect && (
        <div
          className="demo-spot"
          style={{
            top: rect.top - 6, left: rect.left - 6,
            width: rect.width + 12, height: rect.height + 12,
          }}
          aria-hidden="true"
        />
      )}
      <div className="demo-card" style={{ top: card.top, left: card.left }}>
        <div className="demo-card-head">
          <span className="demo-step-num">Step {idx + 1} / {STEPS.length}</span>
          {step.hint && <kbd className="hint">{step.hint}</kbd>}
          <button className="btn-link demo-x" onClick={onClose} aria-label="Exit demo mode">✕</button>
        </div>
        <h3 className="demo-title">{step.title}</h3>
        <p className="demo-desc">{step.desc}</p>
        <ol className="demo-list" aria-label="Demo checklist">
          {STEPS.map((s, i) => (
            <li
              key={s.id}
              className={`demo-li ${i === idx ? "is-cur" : ""} ${done.has(s.id) ? "is-done" : ""}`}
            >
              <button
                className="demo-li-btn"
                onClick={() => jump(i)}
                aria-current={i === idx ? "step" : undefined}
                aria-label={`Go to step ${i + 1}: ${s.title}`}
              >
                <span className="demo-li-check" aria-hidden="true">
                  {done.has(s.id) ? "✓" : i + 1}
                </span>
                <span>{s.title}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="demo-actions">
          <button className="btn btn-xs" onClick={prev} disabled={idx === 0} aria-label="Previous step">← Back</button>
          <button className="btn btn-primary btn-xs" onClick={next} aria-label="Next step">
            {idx === STEPS.length - 1 ? "Finish ✓" : "Next →"}
          </button>
        </div>
      </div>
    </div>
  );
}
