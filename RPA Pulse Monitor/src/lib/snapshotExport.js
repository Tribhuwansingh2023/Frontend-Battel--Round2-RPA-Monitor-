// Bounty Task 3 — Snapshot export.
// Pure client-side CSV builder over the engine's ACTIVE view:
//   filtered + searched + multi-sorted (whatever is on screen).
//
// All work after the initial trigger is pushed to a macrotask
// (setTimeout 0) so the 200ms stream tick never blocks.

export const SNAPSHOT_HEADERS = [
  "project_id", "company_id", "project_name", "start_date",
  "completion_date", "project_status", "automation_type", "robots_deployed",
  "budget_usd", "annual_savings_usd", "roi_percent", "department",
  "implementation_partner", "country", "industry", "employee_hours_saved",
  "ai_enabled", "cloud_deployment",
];

function escape(val) {
  if (val === null || val === undefined) return "";
  const str = String(val);
  
  // CSV INJECTION PREVENTION
  // Prefix dangerous Excel/Sheets formula starters with tab character
  // This neutralizes =SUM(), +cmd, -cmd, @SUM() execution in Excel
  let safe = str;
  if (str.length > 0 && (
    str[0] === "=" ||
    str[0] === "+" ||
    str[0] === "-" ||
    str[0] === "@" ||
    str[0] === "\t" ||
    str[0] === "\r"
  )) {
    safe = "\t" + str;
  }
  
  // Standard CSV escaping
  if (safe.includes(",") || safe.includes('"') || 
      safe.includes("\n") || safe.includes("\r")) {
    return '"' + safe.replace(/"/g, '""') + '"';
  }
  return safe;
}

function rawValue(row, key) {
  const v = row?.[key];
  if (v === null || v === undefined) return "";
  if (typeof v === "boolean") return v ? "true" : "false";
  return v;
}

function describeSortChain(engine) {
  const sc = engine?.sortConfig || [];
  if (!sc.length) return "stream order";
  return sc.map((s) => `${s.field} ${String(s.dir || "asc").toLowerCase()}`).join(" → ");
}

function describeFilters(engine) {
  let n = 0;
  try {
    const f = engine?.filters || {};
    for (const k of Object.keys(f)) {
      const v = f[k];
      if (Array.isArray(v)) n += v.length ? 1 : 0;
      else if (v && typeof v === "object") n += Object.keys(v).length ? 1 : 0;
      else if (v) n += 1;
    }
  } catch {}
  if (engine?.search && String(engine.search).trim()) n += 1;
  if (engine?.groupBy) n += 1;
  return n;
}

// Returns a Promise that resolves with { count, filename, sortChain, filterCount }.
export function buildAndDownloadSnapshot(engine) {
  return new Promise((resolve, reject) => {
    setTimeout(() => {
      try {
        const rows = typeof engine.getViewRows === "function"
          ? engine.getViewRows()
          : (engine.getView ? engine.getView().filter((r) => !r.__group) : []);

        const lines = new Array(rows.length + 1);
        lines[0] = SNAPSHOT_HEADERS.join(",");
        for (let i = 0; i < rows.length; i++) {
          const r = rows[i];
          const out = new Array(SNAPSHOT_HEADERS.length);
          for (let k = 0; k < SNAPSHOT_HEADERS.length; k++) {
            out[k] = escape(rawValue(r, SNAPSHOT_HEADERS[k]));
          }
          lines[i + 1] = out.join(",");
        }
        const BOM = "\uFEFF";
        const csv = BOM + lines.join("\n");

        const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
        const url = URL.createObjectURL(blob);
        const ts = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
        const filename = `rpa-snapshot-${ts}-${rows.length}rows.csv`;

        const link = document.createElement("a");
        link.href = url;
        link.download = filename;
        link.rel = "noopener";
        link.click();
        setTimeout(() => URL.revokeObjectURL(url), 100);

        resolve({
          count: rows.length,
          filename,
          sortChain: describeSortChain(engine),
          filterCount: describeFilters(engine),
        });
      } catch (err) {
        reject(err);
      }
    }, 0);
  });
}
