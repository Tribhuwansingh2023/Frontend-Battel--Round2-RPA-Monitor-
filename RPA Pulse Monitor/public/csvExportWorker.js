// Off-main-thread CSV builder. Receives precomputed rows + column defs and
// streams progress updates back to the UI before posting the final Blob.
/* eslint-disable */

const MONTHS = ["Jan","Feb","Mar","Apr","May","Jun","Jul","Aug","Sep","Oct","Nov","Dec"];

function isoDate(v) {
  if (v == null || v === "") return "";
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return m[1] + "-" + m[2] + "-" + m[3];
  const d = new Date(s);
  if (isNaN(d.getTime())) return s;
  return d.toISOString().slice(0, 10);
}
function prettyDate(v) {
  const iso = isoDate(v);
  if (!iso) return "";
  const parts = iso.split("-");
  const i = parseInt(parts[1], 10) - 1;
  if (i < 0 || i > 11) return iso;
  return MONTHS[i] + " " + parseInt(parts[2], 10) + ", " + parts[0];
}
function prettyMoney(v) {
  const n = Math.round(Number(v) || 0);
  return "$" + n.toLocaleString("en-US");
}
function prettyRoi(v) {
  const n = Number(v);
  if (!isFinite(n)) return "";
  return (Math.round(n * 100) / 100).toFixed(2) + "%";
}
function rawBool(v) {
  if (v === true || v === 1 || v === "true" || v === "True" || v === "1" || v === "Yes" || v === "yes") return "Yes";
  if (v === false || v === 0 || v === "false" || v === "False" || v === "0" || v === "No" || v === "no") return "No";
  return v == null ? "" : String(v);
}
function fmtValue(kind, raw, formatted) {
  if (raw == null || raw === "") return "";
  switch (kind) {
    case "money": return formatted ? prettyMoney(raw) : String(Math.round(Number(raw) || 0));
    case "roi":   return formatted ? prettyRoi(raw) : (Math.round(Number(raw) * 100) / 100).toString();
    case "num":   return formatted ? Number(raw).toLocaleString("en-US") : String(Math.round(Number(raw) || 0));
    case "date":  return formatted ? prettyDate(raw) : isoDate(raw);
    case "bool":  return rawBool(raw);
    default:      return String(raw);
  }
}
function escape(v) {
  if (v == null || v === undefined) return "";
  let s = String(v);
  if (/^[=+\-@]/.test(s)) s = "\t" + s;
  if (s.indexOf(",") !== -1 || s.indexOf('"') !== -1 || s.indexOf("\n") !== -1) {
    return '"' + s.replace(/"/g, '""') + '"';
  }
  return s;
}

self.onmessage = function (e) {
  const data = e.data || {};
  const rows = data.rows || [];
  const cols = data.cols || [];
  const formatted = !!data.formatted;
  const CHUNK = 2500;
  const parts = [];

  parts.push(cols.map(function (c) { return escape(c.label); }).join(",") + "\n");
  self.postMessage({ type: "progress", done: 0, total: rows.length });

  for (let i = 0; i < rows.length; i += CHUNK) {
    const end = Math.min(i + CHUNK, rows.length);
    let s = "";
    for (let j = i; j < end; j++) {
      const r = rows[j];
      const out = new Array(cols.length);
      for (let k = 0; k < cols.length; k++) {
        const c = cols[k];
        out[k] = escape(fmtValue(c.kind, r[c.key], formatted));
      }
      s += out.join(",") + "\n";
    }
    parts.push(s);
    self.postMessage({ type: "progress", done: end, total: rows.length });
  }

  const blob = new Blob(parts, { type: "text/csv;charset=utf-8" });
  self.postMessage({ type: "done", blob: blob, total: rows.length });
};
