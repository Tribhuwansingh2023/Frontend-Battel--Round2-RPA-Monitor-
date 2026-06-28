import { useEffect, useRef, useState } from "react";

function Counter({ label, value, format, color }) {
  const prev = useRef(value);
  const [bump, setBump] = useState(0);
  useEffect(() => {
    if (prev.current !== value) {
      prev.current = value;
      setBump((b) => b + 1);
    }
  }, [value]);
  return (
    <div className="kpi">
      <div className="kpi-label">{label}</div>
      <div key={bump} className="kpi-value counter-tick" style={{ color }}>
        {format(value)}
      </div>
    </div>
  );
}

export default function KpiDashboard({ engine }) {
  const k = engine.kpi;
  return (
    <div className="kpi-strip">
      <Counter
        label="Total Streamed Rows"
        value={k.totalProcessed}
        color="var(--c-cyan)"
        format={(n) => n.toLocaleString("en-US")}
      />
      <Counter
        label="Active Robots Deployed"
        value={k.activeRobots}
        color="var(--c-green)"
        format={(n) => n.toLocaleString("en-US")}
      />
      <Counter
        label="Cumulative Annual Savings"
        value={k.cumulativeSavings}
        color="var(--c-amber)"
        format={(n) => "$" + Math.round(n).toLocaleString("en-US")}
      />
    </div>
  );
}
