export default function InfraToggles({ engine }) {
  const p = engine.panels;
  const items = [
    { key: "kpi", label: "KPI Strip" },
    { key: "grid", label: "Grid Window" },
    { key: "analytics", label: "Analytics Chart" },
    { key: "infra", label: "Infra Toggles" },
  ];
  return (
    <div className="panel infra">
      <div className="panel-title">Panels</div>
      <div className="toggle-grid">
        {items.map((it) => (
          <button
            key={it.key}
            className={`toggle ${p[it.key] ? "on" : "off"}`}
            onClick={() => engine.togglePanel(it.key)}
          >
            <span className="dot" />
            {it.label}
            <span className="state">{p[it.key] ? "ON" : "OFF"}</span>
          </button>
        ))}
      </div>
      <div className="infra-meta">
        <div>
          <span className="muted">Rows in memory:</span>{" "}
          {engine.rows.size.toLocaleString()}
        </div>
        <div>
          <span className="muted">Sort chain:</span>{" "}
          {engine.sortConfig.length
            ? engine.sortConfig
                .map((s, i) => `${i + 1}.${s.col} ${s.dir}`)
                .join(" → ")
            : "none"}
        </div>
        <div>
          <span className="muted">Status:</span>{" "}
          {engine.paused ? (
            <span style={{ color: "var(--c-amber)" }}>PAUSED · {engine.queuedCount()} queued</span>
          ) : (
            <span style={{ color: "var(--c-green)" }}>LIVE</span>
          )}
        </div>
      </div>
    </div>
  );
}
