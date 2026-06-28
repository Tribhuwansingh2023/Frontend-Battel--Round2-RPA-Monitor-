import { useMemo, useState, useEffect } from "react";

const DAY = 86400000;

function isoToDay(iso) {
  if (!iso) return 0;
  return Math.floor(new Date(iso + "T00:00:00Z").getTime() / DAY);
}
function dayToIso(day) {
  return new Date(day * DAY).toISOString().slice(0, 10);
}

export default function DateRangeFilter({ engine, tick }) {
  const { field, from, to } = engine.dateRange;
  // recompute bounds when rows update; tick drives refresh
  const bounds = useMemo(() => engine.getDateBounds(field), [engine, field, tick]);

  const min = bounds.min ? isoToDay(bounds.min) : 0;
  const max = bounds.max ? isoToDay(bounds.max) : 0;
  const span = Math.max(1, max - min);

  const fromDay = from ? Math.max(min, isoToDay(from)) : min;
  const toDay = to ? Math.min(max, isoToDay(to)) : max;

  const [localFrom, setLocalFrom] = useState(fromDay);
  const [localTo, setLocalTo] = useState(toDay);

  useEffect(() => { setLocalFrom(fromDay); }, [fromDay]);
  useEffect(() => { setLocalTo(toDay); }, [toDay]);

  const commit = (f, t) => {
    if (!bounds.min || !bounds.max) return;
    const a = Math.min(f, t);
    const b = Math.max(f, t);
    engine.setDateRange(dayToIso(a), dayToIso(b));
  };

  const onFrom = (v) => {
    const n = Math.min(parseInt(v, 10), localTo);
    setLocalFrom(n);
    commit(n, localTo);
  };
  const onTo = (v) => {
    const n = Math.max(parseInt(v, 10), localFrom);
    setLocalTo(n);
    commit(localFrom, n);
  };

  const disabled = !bounds.min;
  const leftPct = span ? ((localFrom - min) / span) * 100 : 0;
  const rightPct = span ? ((localTo - min) / span) * 100 : 100;

  return (
    <div className="daterange" role="group" aria-label="Date range filter">
      <div className="daterange-head">
        <label className="daterange-label" htmlFor="date-field-sel">
          Date
        </label>
        <select
          id="date-field-sel"
          className="dr-select"
          value={field}
          onChange={(e) => engine.setDateField(e.target.value)}
          aria-label="Date field to filter on"
        >
          <option value="start_date">start_date</option>
          <option value="completion_date">completion_date</option>
        </select>
        <span className="dr-range-text" aria-live="polite">
          {disabled ? "awaiting data…" : `${dayToIso(localFrom)} → ${dayToIso(localTo)}`}
        </span>
        <div className="dr-presets" role="group" aria-label="Date presets">
          {[7, 30, 90].map((d) => (
            <button
              key={d}
              className="btn"
              disabled={disabled}
              onClick={() => engine.setDatePreset(d)}
              aria-label={`Last ${d} days`}
              title={`Last ${d} days relative to dataset max`}
            >
              {d}d
            </button>
          ))}
          <button
            className="btn"
            disabled={disabled || (!from && !to)}
            onClick={() => engine.clearDateRange()}
            aria-label="Clear date range"
          >
            ✕
          </button>
        </div>
      </div>
      <div className={`dr-slider ${disabled ? "is-disabled" : ""}`} aria-hidden={disabled}>
        <div className="dr-track" />
        <div
          className="dr-track-active"
          style={{ left: leftPct + "%", right: 100 - rightPct + "%" }}
        />
        <input
          type="range"
          min={min}
          max={max}
          value={localFrom}
          step={1}
          onChange={(e) => onFrom(e.target.value)}
          disabled={disabled}
          aria-label={`Start date, currently ${dayToIso(localFrom)}`}
          className="dr-thumb dr-thumb-a"
        />
        <input
          type="range"
          min={min}
          max={max}
          value={localTo}
          step={1}
          onChange={(e) => onTo(e.target.value)}
          disabled={disabled}
          aria-label={`End date, currently ${dayToIso(localTo)}`}
          className="dr-thumb dr-thumb-b"
        />
      </div>
    </div>
  );
}
