// StateEngine: Map-based O(1) updates, decoupled from React render loop.
// Single source of truth for streamed RPA rows.

const PANEL_KEY = "rpa_panels_v1";
const COLS_KEY = "rpa_columns_v1";
const SEL_KEY = "rpa_selected_v1";
const PRESETS_KEY = "rpa_presets_v1";
const RULES_KEY = "rpa_rules_v1";
const HISTORY_KEY = "rpa_search_history_v1";
const NAMED_KEY = "rpa_named_searches_v1";
const GROUP_KEY = "rpa_groupby_v1";
const ANNOUNCE_CAP = 80;
const HISTORY_CAP = 12;


// Field aliases supported by the advanced query parser.
// Maps short keyword → actual row field key.
const SEARCH_FIELD_ALIASES = {
  status: "project_status",
  type: "automation_type",
  dept: "department",
  department: "department",
  partner: "implementation_partner",
  country: "country",
  industry: "industry",
  company: "company_id",
  project: "project_name",
  name: "project_name",
  id: "project_id",
  roi: "roi_percent",
  budget: "budget_usd",
  savings: "annual_savings_usd",
  robots: "robots_deployed",
  hours: "employee_hours_saved",
  ai: "ai_enabled",
  cloud: "cloud_deployment",
  start: "start_date",
  done: "completion_date",
  end: "completion_date",
};
const SEARCH_NUMERIC_FIELDS = new Set([
  "roi_percent", "budget_usd", "annual_savings_usd",
  "robots_deployed", "employee_hours_saved",
]);
const SEARCH_BOOL_FIELDS = new Set(["ai_enabled", "cloud_deployment"]);

// Fields whose text content participates in unscoped (bare-keyword) fuzzy match —
// must mirror the haystack built in _passesFilters.
const HIGHLIGHT_FIELDS = new Set([
  "project_name","company_id","implementation_partner","country",
  "project_status","automation_type","department","industry","project_id",
]);

// Autocomplete metadata for the search box.
export const SEARCH_FIELD_HINTS = [
  { name: "status",   desc: "project_status (Active, Completed, Failed, …)", kind: "text" },
  { name: "country",  desc: "country",                                       kind: "text" },
  { name: "partner",  desc: "implementation_partner",                        kind: "text" },
  { name: "company",  desc: "company_id",                                    kind: "text" },
  { name: "project",  desc: "project_name",                                  kind: "text" },
  { name: "name",     desc: "project_name (alias)",                          kind: "text" },
  { name: "id",       desc: "project_id",                                    kind: "text" },
  { name: "type",     desc: "automation_type",                               kind: "text" },
  { name: "dept",     desc: "department",                                    kind: "text" },
  { name: "industry", desc: "industry",                                      kind: "text" },
  { name: "roi",      desc: "roi_percent — numeric (>, <, .., =)",           kind: "num"  },
  { name: "budget",   desc: "budget_usd — numeric",                          kind: "num"  },
  { name: "savings",  desc: "annual_savings_usd — numeric",                  kind: "num"  },
  { name: "robots",   desc: "robots_deployed — numeric",                     kind: "num"  },
  { name: "hours",    desc: "employee_hours_saved — numeric",                kind: "num"  },
  { name: "ai",       desc: "ai_enabled — yes / no",                         kind: "bool" },
  { name: "cloud",    desc: "cloud_deployment — yes / no",                   kind: "bool" },
  { name: "start",    desc: "start_date",                                    kind: "text" },
  { name: "done",     desc: "completion_date (alias: end)",                  kind: "text" },
];
export const SEARCH_OP_HINTS = {
  num:  [">", ">=", "<", "<=", "=", "..(range)"],
  bool: ["yes", "no"],
  text: [],
};
export const GROUPABLE_FIELDS = [
  { key: "project_status",   label: "Status" },
  { key: "country",          label: "Country" },
  { key: "automation_type",  label: "Type" },
  { key: "department",       label: "Department" },
  { key: "industry",         label: "Industry" },
  { key: "implementation_partner", label: "Partner" },
  { key: "ai_enabled",       label: "AI enabled" },
  { key: "cloud_deployment", label: "Cloud" },
];


// Parse advanced query into a structured plan.
// Supports:  word   "exact phrase"   -negated   field:value   field:>10   field:10..50   /regex/i
export function parseSearchQuery(raw) {
  const plan = { tokens: [], errors: [] };
  if (!raw) return plan;
  const re = /(-)?(?:([a-zA-Z_]+):)?(?:"([^"]*)"|\/([^\/]+)\/([a-z]*)|(\S+))/g;
  let m;
  while ((m = re.exec(raw)) !== null) {
    const neg = !!m[1];
    const fieldKey = m[2] ? (SEARCH_FIELD_ALIASES[m[2].toLowerCase()] || m[2].toLowerCase()) : null;
    const phrase = m[3];
    const rxBody = m[4];
    const rxFlags = m[5] || "";
    const bare = m[6];

    if (rxBody != null) {
      try {
        plan.tokens.push({ kind: "regex", neg, field: fieldKey, rx: new RegExp(rxBody, rxFlags || "i") });
      } catch (e) { plan.errors.push(`Bad regex /${rxBody}/`); }
      continue;
    }
    const val = phrase != null ? phrase : bare;
    if (val == null || val === "") continue;
    if (fieldKey && SEARCH_NUMERIC_FIELDS.has(fieldKey)) {
      const num = parseNumericOp(val);
      if (num) { plan.tokens.push({ kind: "num", neg, field: fieldKey, ...num }); continue; }
    }
    if (fieldKey && SEARCH_BOOL_FIELDS.has(fieldKey)) {
      const truthy = /^(1|y|yes|true|on)$/i.test(val);
      plan.tokens.push({ kind: "bool", neg, field: fieldKey, want: truthy });
      continue;
    }
    plan.tokens.push({
      kind: "text", neg, field: fieldKey, exact: phrase != null,
      val: val.toLowerCase(),
    });
  }
  return plan;
}

function parseNumericOp(s) {
  const range = s.match(/^(-?\d+(?:\.\d+)?)\.\.(-?\d+(?:\.\d+)?)$/);
  if (range) return { op: "range", a: parseFloat(range[1]), b: parseFloat(range[2]) };
  const cmp = s.match(/^(>=|<=|>|<|=)?(-?\d+(?:\.\d+)?)$/);
  if (!cmp) return null;
  return { op: cmp[1] || "=", a: parseFloat(cmp[2]) };
}

function evalNumericToken(rowVal, t) {
  const v = typeof rowVal === "number" ? rowVal : parseFloat(rowVal);
  if (!Number.isFinite(v)) return false;
  switch (t.op) {
    case ">": return v > t.a;
    case ">=": return v >= t.a;
    case "<": return v < t.a;
    case "<=": return v <= t.a;
    case "=": return Math.abs(v - t.a) < 1e-6;
    case "range": return v >= Math.min(t.a, t.b) && v <= Math.max(t.a, t.b);
  }
  return false;
}

const DEFAULT_PANELS = {
  kpi: true,
  grid: true,
  analytics: true,
  infra: true,
  perf: true,
};

const FUZZY_FIELDS = [
  "project_name",
  "company_id",
  "implementation_partner",
  "country",
];

// Multi-select filter fields (expanded).
export const CATEGORICAL_FIELDS = [
  "project_status",
  "automation_type",
  "department",
  "industry",
  "country",
  "ai_enabled",
  "cloud_deployment",
];

const BOOL_FIELDS = new Set(["ai_enabled", "cloud_deployment"]);

// Authoritative column registry used by grid + CSV export + chooser.
export const ALL_COLUMNS = [
  { key: "project_id", label: "ID", w: 90, kind: "string" },
  { key: "project_name", label: "Project", w: 200, kind: "string" },
  { key: "company_id", label: "Company", w: 110, kind: "string" },
  { key: "project_status", label: "Status", w: 110, kind: "status" },
  { key: "automation_type", label: "Type", w: 130, kind: "string" },
  { key: "robots_deployed", label: "Robots", w: 80, kind: "num" },
  { key: "budget_usd", label: "Budget", w: 130, kind: "money" },
  { key: "annual_savings_usd", label: "Savings", w: 130, kind: "money" },
  { key: "roi_percent", label: "ROI %", w: 90, kind: "roi" },
  { key: "department", label: "Department", w: 130, kind: "string" },
  { key: "implementation_partner", label: "Partner", w: 150, kind: "string" },
  { key: "employee_hours_saved", label: "Hours", w: 100, kind: "num" },
  { key: "country", label: "Country", w: 110, kind: "string" },
  { key: "industry", label: "Industry", w: 130, kind: "string" },
  { key: "ai_enabled", label: "AI", w: 60, kind: "bool" },
  { key: "cloud_deployment", label: "Cloud", w: 80, kind: "bool" },
  { key: "start_date", label: "Start", w: 110, kind: "date" },
  { key: "completion_date", label: "Done", w: 110, kind: "date" },
];

const DEFAULT_VISIBLE = new Set([
  "project_id", "project_name", "company_id", "project_status",
  "automation_type", "robots_deployed", "budget_usd", "annual_savings_usd",
  "roi_percent", "department", "employee_hours_saved", "country",
  "industry", "ai_enabled",
]);

const DEFAULT_RULES = {
  enabled: true,
  roiBelow: 0,           // ROI < 0% → alert
  budgetAbove: 1_000_000, // budget > $1M → warn
  savingsAbove: 500_000,  // savings > $500k → highlight
  failStatus: true,       // any "Failed" → alert
};

function toNumber(v) {
  if (v === null || v === undefined || v === "") return 0;
  const n = typeof v === "number" ? v : parseFloat(v);
  return Number.isFinite(n) ? n : 0;
}

export function isoDate(v) {
  if (v == null || v === "") return "";
  const s = String(v).trim();
  const m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  const d = new Date(s);
  if (Number.isNaN(d.getTime())) return "";
  return d.toISOString().slice(0, 10);
}

export function normalizedValue(row, field) {
  const v = row[field];
  if (BOOL_FIELDS.has(field)) {
    const on = v === true || v === 1 || v === "1" ||
      (typeof v === "string" && /^(true|yes)$/i.test(v));
    return on ? "Yes" : "No";
  }
  return v;
}

export class StateEngine {
  constructor() {
    this.rows = new Map(); // uid -> row
    this.order = []; // insertion order of uids

    this.kpi = {
      totalProcessed: 0,
      activeRobots: 0,
      cumulativeSavings: 0,
    };

    // Filter / sort / search state
    this.filters = Object.fromEntries(CATEGORICAL_FIELDS.map((k) => [k, new Set()]));
    this.search = "";
    this._searchPlan = { tokens: [], errors: [] };
    this.searchHistory = this.loadHistory();
    this.sortConfig = [];

    // Date range (single active field + bounds, ISO yyyy-mm-dd strings)
    this.dateRange = { field: "start_date", from: null, to: null };
    this._dateBounds = null;     // { field: { min, max } }
    this._dateBoundsStamp = 0;

    // Pause
    this.paused = false;
    this.pauseQueue = [];

    this.panels = this.loadPanels();
    this.visibleColumns = this.loadColumns();
    this.selectedId = this.loadSelected();

    this.announcements = [];
    this.announcement = null;

    // Rule-based alerts
    this.alertRules = this.loadRules();
    this._alertAccum = { fail: 0, roi: 0, budget: 0, savings: 0, last: 0 };

    // Named presets
    this.presets = this.loadPresets();

    this.subs = new Set();

    this.alerts = new Map(); // uid -> { kind }
    this._alertTimers = new Map(); // uid -> timeoutId — guarantees we always
                                   // clearTimeout before re-arming for the same row

    this._view = [];
    this._viewDirty = true;

    // ---- Live perf HUD telemetry ----
    this._batchRing = []; // { t, n, dur }
    this._batchRingMs = 5000;

    // ---- Time-travel KPI timeline (rolling 120s) ----
    this._kpiTimeline = []; // { t, totalProcessed, activeRobots, cumulativeSavings, view, queue }
    this._kpiTimelineMs = 120000;
    this.playback = { active: false, t: null }; // user-selected timestamp during scrub

    // ---- Grouping (visible matches) ----
    try { this.groupBy = localStorage.getItem(GROUP_KEY) || null; } catch { this.groupBy = null; }

    // ---- Named search presets (separate from full UI presets) ----
    this.savedSearches = this.loadSavedSearches();

  }


  subscribe(fn) { this.subs.add(fn); return () => this.subs.delete(fn); }
  _emit() { this.subs.forEach((fn) => fn()); }

  // Tear-down for HMR / unmount: clear every pending alert timer and
  // drop subscriber refs so React state setters can be GC'd. Drains the
  // pause queue in-place via splice(0) so any retained closure sees an
  // empty array rather than a dangling old reference.
  destroy() {
    this._alertTimers.forEach((tid) => clearTimeout(tid));
    this._alertTimers.clear();
    this.alerts.clear();
    this.subs.clear();
    if (Array.isArray(this.pauseQueue)) this.pauseQueue.splice(0);
  }

  // Visual alert flash — class-toggle approach. Always clearTimeout the
  // previous timer for this uid before re-arming, so rapidly re-flashed
  // rows don't leak timers or clear the class early.
  _triggerAlert(uid, kind) {
    const prev = this._alertTimers.get(uid);
    if (prev) clearTimeout(prev);
    this.alerts.set(uid, { kind });
    try { console.log(`[alert] ${kind} · ${uid}`); } catch {}
    const tid = setTimeout(() => {
      this.alerts.delete(uid);
      this._alertTimers.delete(uid);
      this._emit();
    }, 1400);
    this._alertTimers.set(uid, tid);
  }

  // ---------- Panels ----------
  loadPanels() {
    try {
      const raw = localStorage.getItem(PANEL_KEY);
      if (!raw) return { ...DEFAULT_PANELS };
      return { ...DEFAULT_PANELS, ...JSON.parse(raw) };
    } catch { return { ...DEFAULT_PANELS }; }
  }
  savePanels() {
    try { localStorage.setItem(PANEL_KEY, JSON.stringify(this.panels)); } catch {}
  }
  togglePanel(name) {
    this.panels[name] = !this.panels[name];
    this.savePanels();
    try { this.announce(`${name} panel ${this.panels[name] ? "shown" : "hidden"}.`); } catch {}
    this._emit();
  }
  setPanel(name, on) {
    this.panels[name] = !!on;
    this.savePanels();
    this._emit();
  }

  // ---------- Stream ingestion ----------
  process(batch) {
    if (!batch || !batch.length) return;
    if (this.paused) {
      this.pauseQueue.push(batch);
      this._emit();
      return;
    }
    this._applyBatch(batch);
    this._viewDirty = true;
    this._emit();
  }

  _applyBatch(batch) {
    const t0 = performance.now();

    const now = performance.now();
    const rules = this.alertRules;
    let acc = this._alertAccum;
    for (let i = 0; i < batch.length; i++) {
      const row = batch[i];
      const uid = row.project_id;
      if (uid == null) continue;

      const prev = this.rows.get(uid);
      const robots = toNumber(row.robots_deployed);
      const savings = toNumber(row.annual_savings_usd);
      const status = row.project_status;
      const roi = toNumber(row.roi_percent);
      const budget = toNumber(row.budget_usd);

      if (prev) {
        this.kpi.activeRobots += robots - toNumber(prev.robots_deployed);
        this.kpi.cumulativeSavings += savings - toNumber(prev.annual_savings_usd);
      } else {
        this.kpi.activeRobots += robots;
        this.kpi.cumulativeSavings += savings;
        this.order.push(uid);
      }
      this.kpi.totalProcessed += 1;

      row._budget = budget;
      row._savings = savings;
      row._roi = Math.round(roi * 100) / 100;
      row._robots = robots;
      row._hours = toNumber(row.employee_hours_saved);

      this.rows.set(uid, row);

      // Visual alert indicators — ALWAYS fire for hard failures, regardless
      // of rules.enabled, so demo anomalies are unmistakable on screen.
      let kind = null;
      if (status === "Failed") { kind = "fail"; acc.fail++; }
      else if (roi < 0) { kind = "fail"; acc.roi++; }
      else if (rules.enabled && this._passesFilters(row)) {
        if (roi < rules.roiBelow) { kind = "fail"; acc.roi++; }
        else if (budget > rules.budgetAbove) { kind = "warn"; acc.budget++; }
        else if (savings > rules.savingsAbove) { kind = "good"; acc.savings++; }
      }
      if (kind) this._triggerAlert(uid, kind);
    }

    // Throttled announcement of new matching alerts (1.5s window)
    if ((now - acc.last) > 1500) {
      const parts = [];
      if (acc.fail) parts.push(`${acc.fail} failed/ROI<0`);
      if (acc.roi && !parts.length) parts.push(`${acc.roi} ROI breaches`);
      if (acc.budget) parts.push(`${acc.budget} over $${(rules.budgetAbove/1e6).toFixed(1)}M budget`);
      if (acc.savings) parts.push(`${acc.savings} savings > $${(rules.savingsAbove/1000).toFixed(0)}k`);
      if (parts.length) this.announce(`Alert: ${parts.join(", ")}.`);
      this._alertAccum = { fail: 0, roi: 0, budget: 0, savings: 0, last: now };
    }

    // ---- Perf telemetry ----
    const dur = performance.now() - t0;
    const ring = this._batchRing;
    ring.push({ t: now, n: batch.length, dur });
    const cutoff = now - this._batchRingMs;
    while (ring.length && ring[0].t < cutoff) ring.shift();

    // ---- KPI timeline sampling (~3 Hz) ----
    const tl = this._kpiTimeline;
    const wallT = Date.now();
    if (!tl.length || wallT - tl[tl.length - 1].t > 330) {
      tl.push({
        t: wallT,
        totalProcessed: this.kpi.totalProcessed,
        activeRobots: this.kpi.activeRobots,
        cumulativeSavings: this.kpi.cumulativeSavings,
        view: this._view.length,
        queue: this.queuedCount(),
        rate: ring.length ? ring.reduce((s, x) => s + x.n, 0) / (this._batchRingMs / 1000) : 0,
      });
      const tlCutoff = wallT - this._kpiTimelineMs;
      while (tl.length && tl[0].t < tlCutoff) tl.shift();
    }
  }

  // ---- Live perf metrics ----
  getBatchMetrics() {
    const ring = this._batchRing;
    if (!ring.length) {
      return { batchesPerSec: 0, rowsPerSec: 0, avgDurMs: 0, queue: this.queuedCount(), rows: 0, batches: 0, lastDurMs: 0 };
    }
    const span = Math.max((ring[ring.length - 1].t - ring[0].t) / 1000, 0.001);
    let n = 0, dur = 0;
    for (const x of ring) { n += x.n; dur += x.dur; }
    return {
      batchesPerSec: ring.length / span,
      rowsPerSec: n / span,
      avgDurMs: dur / ring.length,
      lastDurMs: ring[ring.length - 1].dur,
      queue: this.queuedCount(),
      rows: n,
      batches: ring.length,
    };
  }

  // ---- KPI timeline + playback ----
  getKpiTimeline() { return this._kpiTimeline; }
  getKpiAt(ts) {
    const tl = this._kpiTimeline;
    if (!tl.length) return null;
    if (ts <= tl[0].t) return tl[0];
    if (ts >= tl[tl.length - 1].t) return tl[tl.length - 1];
    // Binary search
    let lo = 0, hi = tl.length - 1;
    while (lo + 1 < hi) {
      const mid = (lo + hi) >> 1;
      if (tl[mid].t <= ts) lo = mid; else hi = mid;
    }
    return tl[lo];
  }
  setPlayback(ts) {
    if (ts == null) {
      if (this.playback.active) this.announce("Time-travel exited. Live view restored.");
      this.playback = { active: false, t: null };
    } else {
      this.playback = { active: true, t: ts };
    }
    this._emit();
  }

  // ---- Full snapshot export / import (JSON file) ----
  exportFullSnapshot() {
    return {
      v: 1,
      kind: "rpa-monitor-snapshot",
      ts: Date.now(),
      state: this.snapshotState(),
      rules: { ...this.alertRules },
      presets: this.presets.map((p) => ({ ...p, snapshot: { ...p.snapshot } })),
      panels: { ...this.panels },
      selectedId: this.selectedId,
    };
  }
  importFullSnapshot(obj) {
    if (!obj || typeof obj !== "object") return false;
    if (obj.kind && obj.kind !== "rpa-monitor-snapshot") return false;
    if (obj.rules) {
      this.alertRules = { ...DEFAULT_RULES, ...obj.rules };
      this.saveRules();
    }
    if (Array.isArray(obj.presets)) {
      this.presets = obj.presets.filter((p) => p && p.name);
      this.savePresetsList();
    }
    if (obj.panels && typeof obj.panels === "object") {
      this.panels = { ...DEFAULT_PANELS, ...obj.panels };
      this.savePanels();
    }
    if (obj.state) this.restoreSnapshot(obj.state, { announce: false });
    if (obj.selectedId !== undefined) this.setSelectedId(obj.selectedId || null);
    this.announce("Snapshot imported. Filters, sort, columns, presets and rules restored.");
    this._emit();
    return true;
  }


  // ---------- A11y announcements ----------
  announce(msg) {
    const entry = { msg, at: performance.now(), id: (this._aid = (this._aid || 0) + 1), ts: Date.now() };
    this.announcement = entry;
    this.announcements.push(entry);
    if (this.announcements.length > ANNOUNCE_CAP) {
      this.announcements.splice(0, this.announcements.length - ANNOUNCE_CAP);
    }
    this._emit();
  }
  clearAnnouncements() { this.announcements = []; this._emit(); }

  // ---------- Pause / Play ----------
  pause() {
    this.paused = true;
    this.announce("Stream paused. Background buffer engaged.");
    this._emit();
  }
  resume() {
    this.paused = false;
    const flushed = this.queuedCount();
    if (this.pauseQueue.length) {
      const drained = this.pauseQueue.splice(0);
      for (let i = 0; i < drained.length; i++) this._applyBatch(drained[i]);
      this._viewDirty = true;
    }
    this.announce(`Stream resumed. Flushed ${flushed} buffered rows.`);
    this._emit();
  }
  setPaused(p) { p ? this.pause() : this.resume(); }
  queuedCount() {
    let c = 0;
    for (let i = 0; i < this.pauseQueue.length; i++) c += this.pauseQueue[i].length;
    return c;
  }

  // ---------- Search / Filter / Sort ----------
  setSearch(q) {
    const raw = (q || "").trim();
    this.search = raw;
    this._searchPlan = parseSearchQuery(raw);
    this._viewDirty = true;
    this._emit();
  }
  searchErrors() { return this._searchPlan.errors || []; }
  searchTokenCount() { return this._searchPlan.tokens.length; }
  loadHistory() {
    try { return JSON.parse(localStorage.getItem(HISTORY_KEY) || "[]"); }
    catch { return []; }
  }
  commitSearchHistory() {
    const q = this.search.trim();
    if (!q) return;
    const next = [q, ...this.searchHistory.filter((x) => x !== q)].slice(0, HISTORY_CAP);
    this.searchHistory = next;
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(next)); } catch {}
    this._emit();
  }
  removeSearchHistory(q) {
    this.searchHistory = this.searchHistory.filter((x) => x !== q);
    try { localStorage.setItem(HISTORY_KEY, JSON.stringify(this.searchHistory)); } catch {}
    this._emit();
  }
  clearSearchHistory() {
    this.searchHistory = [];
    try { localStorage.removeItem(HISTORY_KEY); } catch {}
    this._emit();
  }
  toggleFilter(field, value) {
    const set = this.filters[field];
    if (!set) return;
    if (set.has(value)) set.delete(value);
    else set.add(value);
    this.announce(`Filter ${field}: ${set.size} selected.`);
    this._viewDirty = true;
    this._emit();
  }
  setFilterValues(field, values) {
    if (!this.filters[field]) return;
    this.filters[field] = new Set(values || []);
    this._viewDirty = true;
    this._emit();
  }
  clearFilter(field) {
    if (this.filters[field]) this.filters[field].clear();
    this.announce(`Cleared ${field} filter.`);
    this._viewDirty = true;
    this._emit();
  }
  clearAllFilters() {
    for (const f of Object.keys(this.filters)) this.filters[f].clear();
    this.search = "";
    this._searchPlan = { tokens: [], errors: [] };
    this.dateRange = { ...this.dateRange, from: null, to: null };
    this.announce("All filters cleared.");
    this._viewDirty = true;
    this._emit();
  }
  activeFilterCount() {
    let n = 0;
    for (const f of CATEGORICAL_FIELDS) n += this.filters[f].size;
    if (this.dateRange.from || this.dateRange.to) n += 1;
    if (this.search) n += 1;
    return n;
  }

  setSingleSort(col) {
    const existing = this.sortConfig.find((s) => s.col === col);
    if (!existing) this.sortConfig = [{ col, dir: "asc" }];
    else if (this.sortConfig.length === 1 && existing.dir === "asc") this.sortConfig = [{ col, dir: "desc" }];
    else if (this.sortConfig.length === 1 && existing.dir === "desc") this.sortConfig = [];
    else this.sortConfig = [{ col, dir: "asc" }];
    this._viewDirty = true;
    this._announceSort();
    this._emit();
  }
  addMultiSort(col) {
    const idx = this.sortConfig.findIndex((s) => s.col === col);
    if (idx === -1) this.sortConfig.push({ col, dir: "asc" });
    else {
      const cur = this.sortConfig[idx];
      if (cur.dir === "asc") cur.dir = "desc";
      else this.sortConfig.splice(idx, 1);
    }
    this._viewDirty = true;
    this._announceSort();
    this._emit();
  }
  _announceSort() {
    if (!this.sortConfig.length) this.announce("Sort cleared.");
    else this.announce("Sorting by " + this.sortConfig.map((s, i) => `${i + 1}. ${s.col} ${s.dir}`).join(", "));
  }
  sortInfo(col) {
    const idx = this.sortConfig.findIndex((s) => s.col === col);
    if (idx === -1) return null;
    return { dir: this.sortConfig[idx].dir, priority: idx + 1 };
  }

  // ---------- Date range ----------
  setDateField(field) {
    if (field !== "start_date" && field !== "completion_date") return;
    this.dateRange = { ...this.dateRange, field };
    this._dateBoundsStamp = 0;
    this._viewDirty = true;
    this.announce(`Date filter field: ${field}.`);
    this._emit();
  }
  setDateRange(from, to) {
    this.dateRange = { ...this.dateRange, from: from || null, to: to || null };
    this._viewDirty = true;
    const label = (from || "•") + " → " + (to || "•");
    this.announce(`Date range (${this.dateRange.field}): ${label}.`);
    this._emit();
  }
  setDatePreset(days) {
    const bounds = this.getDateBounds(this.dateRange.field);
    const refIso = bounds.max || new Date().toISOString().slice(0, 10);
    const ref = new Date(refIso + "T00:00:00Z");
    const fromD = new Date(ref.getTime() - days * 86400000);
    const from = fromD.toISOString().slice(0, 10);
    this.setDateRange(from, refIso);
    this.announce(`Date preset: last ${days} days (${from} → ${refIso}).`);
  }
  clearDateRange() {
    this.dateRange = { ...this.dateRange, from: null, to: null };
    this._viewDirty = true;
    this.announce("Date range cleared.");
    this._emit();
  }
  getDateBounds(field) {
    const now = performance.now();
    if (this._dateBounds && this._dateBounds.field === field && (now - this._dateBoundsStamp) < 5000) {
      return this._dateBounds;
    }
    let min = null, max = null;
    for (const row of this.rows.values()) {
      const iso = isoDate(row[field]);
      if (!iso) continue;
      if (min === null || iso < min) min = iso;
      if (max === null || iso > max) max = iso;
    }
    this._dateBounds = { field, min, max };
    this._dateBoundsStamp = now;
    return this._dateBounds;
  }

  // ---------- Alert rules ----------
  loadRules() {
    try {
      const raw = localStorage.getItem(RULES_KEY);
      if (!raw) return { ...DEFAULT_RULES };
      return { ...DEFAULT_RULES, ...JSON.parse(raw) };
    } catch { return { ...DEFAULT_RULES }; }
  }
  saveRules() {
    try { localStorage.setItem(RULES_KEY, JSON.stringify(this.alertRules)); } catch {}
  }
  updateRules(patch) {
    this.alertRules = { ...this.alertRules, ...patch };
    this.saveRules();
    this.announce(`Alert rules updated · ROI<${this.alertRules.roiBelow}% · Budget>$${this.alertRules.budgetAbove.toLocaleString()} · Savings>$${this.alertRules.savingsAbove.toLocaleString()}`);
    this._emit();
  }
  resetRules() {
    this.alertRules = { ...DEFAULT_RULES };
    this.saveRules();
    this.announce("Alert rules reset to defaults.");
    this._emit();
  }

  // ---------- Categorical values ----------
  categoricalValues(field) {
    const set = new Set();
    for (const row of this.rows.values()) {
      const v = normalizedValue(row, field);
      if (v != null && v !== "") set.add(v);
      if (set.size > 200) break;
    }
    return Array.from(set).sort();
  }

  // ---------- View computation ----------
  _passesFilters(row) {
    for (const field of CATEGORICAL_FIELDS) {
      const sel = this.filters[field];
      if (sel.size && !sel.has(normalizedValue(row, field))) return false;
    }
    const dr = this.dateRange;
    if (dr.from || dr.to) {
      const iso = isoDate(row[dr.field]);
      if (!iso) return false;
      if (dr.from && iso < dr.from) return false;
      if (dr.to && iso > dr.to) return false;
    }
    const plan = this._searchPlan;
    if (plan && plan.tokens.length) {
      let hay = null;
      const getHay = () => {
        if (hay == null) {
          hay = (
            (row.project_name || "") + " " +
            (row.company_id || "") + " " +
            (row.implementation_partner || "") + " " +
            (row.country || "") + " " +
            (row.project_status || "") + " " +
            (row.automation_type || "") + " " +
            (row.department || "") + " " +
            (row.industry || "") + " " +
            (row.project_id || "")
          ).toLowerCase();
        }
        return hay;
      };
      for (let i = 0; i < plan.tokens.length; i++) {
        const t = plan.tokens[i];
        let ok = false;
        if (t.kind === "num") {
          ok = evalNumericToken(row[t.field], t);
        } else if (t.kind === "bool") {
          const cur = normalizedValue(row, t.field) === "Yes";
          ok = cur === t.want;
        } else if (t.kind === "regex") {
          if (t.field) ok = t.rx.test(String(row[t.field] ?? ""));
          else ok = t.rx.test(getHay());
        } else { // text
          if (t.field) {
            const v = String(row[t.field] ?? "").toLowerCase();
            ok = t.exact ? v === t.val : v.includes(t.val);
          } else {
            ok = getHay().includes(t.val);
          }
        }
        if (t.neg) ok = !ok;
        if (!ok) return false;
      }
    }
    return true;
  }

  _compare(a, b) {
    const cfg = this.sortConfig;
    for (let i = 0; i < cfg.length; i++) {
      const { col, dir } = cfg[i];
      let av = a[col]; let bv = b[col];
      if (typeof av === "string" || typeof bv === "string") {
        av = av == null ? "" : String(av);
        bv = bv == null ? "" : String(bv);
        const cmp = av.localeCompare(bv);
        if (cmp) return dir === "asc" ? cmp : -cmp;
      } else {
        const an = toNumber(av); const bn = toNumber(bv);
        if (an !== bn) return dir === "asc" ? an - bn : bn - an;
      }
    }
    return 0;
  }

  getView() {
    if (!this._viewDirty) return this._view;
    const arr = [];
    for (const row of this.rows.values()) {
      if (this._passesFilters(row)) arr.push(row);
    }
    if (this.sortConfig.length) arr.sort((a, b) => this._compare(a, b));
    if (this.groupBy) {
      const groups = new Map();
      for (const row of arr) {
        const k = String(normalizedValue(row, this.groupBy) ?? "—") || "—";
        let g = groups.get(k);
        if (!g) { g = []; groups.set(k, g); }
        g.push(row);
      }
      const keys = Array.from(groups.keys()).sort((a, b) => a.localeCompare(b));
      const out = [];
      for (const k of keys) {
        const rows = groups.get(k);
        out.push({ __group: true, key: k, field: this.groupBy, count: rows.length });
        for (let i = 0; i < rows.length; i++) out.push(rows[i]);
      }
      this._view = out;
    } else {
      this._view = arr;
    }
    this._viewDirty = false;
    return this._view;
  }

  // Real data rows only (excludes group-header markers).
  getViewRows() {
    const v = this.getView();
    if (!this.groupBy) return v;
    const out = [];
    for (let i = 0; i < v.length; i++) if (!v[i].__group) out.push(v[i]);
    return out;
  }
  visibleRowCount() { return this.getViewRows().length; }

  // ---------- Grouping ----------
  setGroupBy(field) {
    const f = field || null;
    if (this.groupBy === f) return;
    this.groupBy = f;
    try { f ? localStorage.setItem(GROUP_KEY, f) : localStorage.removeItem(GROUP_KEY); } catch {}
    this._viewDirty = true;
    this.announce(f ? `Grouping by ${f}.` : "Grouping cleared.");
    this._emit();
  }

  // ---------- Named search presets ----------
  loadSavedSearches() {
    try { const a = JSON.parse(localStorage.getItem(NAMED_KEY) || "[]"); return Array.isArray(a) ? a : []; }
    catch { return []; }
  }
  _saveSavedSearches() {
    try { localStorage.setItem(NAMED_KEY, JSON.stringify(this.savedSearches)); } catch {}
  }
  saveNamedSearch(name, q) {
    const n = (name || "").trim();
    const query = ((q == null ? this.search : q) || "").trim();
    if (!n || !query) return;
    const idx = this.savedSearches.findIndex((x) => x.name === n);
    const entry = { name: n, q: query, ts: Date.now() };
    if (idx >= 0) this.savedSearches[idx] = entry;
    else this.savedSearches.push(entry);
    this._saveSavedSearches();
    this.announce(`Saved search "${n}".`);
    this._emit();
  }
  deleteNamedSearch(name) {
    const before = this.savedSearches.length;
    this.savedSearches = this.savedSearches.filter((x) => x.name !== name);
    if (this.savedSearches.length !== before) {
      this._saveSavedSearches();
      this.announce(`Deleted saved search "${name}".`);
      this._emit();
    }
  }
  applyNamedSearch(name) {
    const s = this.savedSearches.find((x) => x.name === name);
    if (!s) return;
    this.setSearch(s.q);
    this.announce(`Loaded saved search "${name}".`);
  }

  // ---------- Match highlighting ----------
  // Returns merged [[start,end], …] index ranges to highlight within `text`
  // for the given column field, based on the active parsed search plan.
  cellHighlightRanges(text, fieldKey) {
    if (text == null || text === "") return [];
    const plan = this._searchPlan;
    if (!plan || !plan.tokens.length) return [];
    const s = String(text);
    const lower = s.toLowerCase();
    const ranges = [];
    for (let i = 0; i < plan.tokens.length; i++) {
      const t = plan.tokens[i];
      if (t.neg) continue;
      if (t.kind === "text") {
        if (t.field) { if (t.field !== fieldKey) continue; }
        else if (!HIGHLIGHT_FIELDS.has(fieldKey)) continue;
        const needle = t.val;
        if (!needle) continue;
        let from = 0;
        while (from <= lower.length) {
          const f = lower.indexOf(needle, from);
          if (f === -1) break;
          ranges.push([f, f + needle.length]);
          from = f + Math.max(needle.length, 1);
        }
      } else if (t.kind === "regex") {
        if (t.field) { if (t.field !== fieldKey) continue; }
        else if (!HIGHLIGHT_FIELDS.has(fieldKey)) continue;
        try {
          const flags = t.rx.flags.includes("g") ? t.rx.flags : t.rx.flags + "g";
          const rx = new RegExp(t.rx.source, flags);
          let m;
          while ((m = rx.exec(s)) !== null) {
            if (m[0].length === 0) { rx.lastIndex++; continue; }
            ranges.push([m.index, m.index + m[0].length]);
          }
        } catch {}
      }
    }
    if (ranges.length < 2) return ranges;
    ranges.sort((a, b) => a[0] - b[0]);
    const merged = [ranges[0].slice()];
    for (let i = 1; i < ranges.length; i++) {
      const last = merged[merged.length - 1];
      if (ranges[i][0] <= last[1]) last[1] = Math.max(last[1], ranges[i][1]);
      else merged.push(ranges[i].slice());
    }
    return merged;
  }

  // ---------- Search autocomplete ----------
  // Given the raw input and the caret position, decide what to suggest.
  // Returns { token, start, end, kind, items } — items: { insert, label, desc }.
  getSearchSuggestions(input, caret) {
    const text = input || "";
    const pos = Math.max(0, Math.min(caret == null ? text.length : caret, text.length));
    // Find boundary of current token (whitespace-separated, ignoring quoted spans is fine here).
    let start = pos;
    while (start > 0 && !/\s/.test(text[start - 1])) start--;
    let end = pos;
    while (end < text.length && !/\s/.test(text[end])) end++;
    let token = text.slice(start, end);
    let leading = "";
    if (token.startsWith("-") || token.startsWith("!")) { leading = token[0]; token = token.slice(1); }
    const colon = token.indexOf(":");
    const items = [];
    if (colon === -1) {
      const q = token.toLowerCase();
      for (const f of SEARCH_FIELD_HINTS) {
        if (!q || f.name.startsWith(q)) {
          items.push({ insert: leading + f.name + ":", label: f.name + ":", desc: f.desc, kind: f.kind });
        }
      }
      return { token, start, end, kind: "field", items: items.slice(0, 8) };
    }
    const fieldName = token.slice(0, colon).toLowerCase();
    const valPart = token.slice(colon + 1);
    const meta = SEARCH_FIELD_HINTS.find((f) => f.name === fieldName);
    const kind = meta?.kind || "text";
    if (kind === "num") {
      const ops = SEARCH_OP_HINTS.num;
      const tail = valPart || "";
      for (const op of ops) {
        const example =
          op === ">"   ? "100" :
          op === ">="  ? "100" :
          op === "<"   ? "0"   :
          op === "<="  ? "50"  :
          op === "="   ? "100" :
          op === "..(range)" ? "10..50" : "";
        const insertOp = op === "..(range)" ? "10..50" : op;
        if (!tail || insertOp.startsWith(tail) || tail.startsWith(insertOp)) {
          items.push({
            insert: leading + fieldName + ":" + insertOp,
            label: fieldName + ":" + insertOp,
            desc: "e.g. " + fieldName + ":" + insertOp + (example && op !== "..(range)" ? "  (try " + example + ")" : ""),
            kind: "op",
          });
        }
      }
    } else if (kind === "bool") {
      for (const v of SEARCH_OP_HINTS.bool) {
        if (!valPart || v.startsWith(valPart.toLowerCase())) {
          items.push({
            insert: leading + fieldName + ":" + v,
            label: fieldName + ":" + v, desc: "boolean", kind: "value",
          });
        }
      }
    } else {
      // Suggest some categorical values discovered from the dataset (cheap, capped).
      const realField =
        ({ status:"project_status", country:"country", partner:"implementation_partner",
           company:"company_id", project:"project_name", name:"project_name", id:"project_id",
           type:"automation_type", dept:"department", industry:"industry",
           start:"start_date", done:"completion_date", end:"completion_date" })[fieldName] || fieldName;
      const seen = new Set();
      const needle = (valPart || "").toLowerCase();
      let scanned = 0;
      for (const row of this.rows.values()) {
        if (scanned++ > 5000) break;
        const v = row[realField];
        if (v == null || v === "") continue;
        const sv = String(v);
        if (!needle || sv.toLowerCase().includes(needle)) {
          if (!seen.has(sv)) {
            seen.add(sv);
            const wrap = /\s/.test(sv) ? `"${sv}"` : sv;
            items.push({
              insert: leading + fieldName + ":" + wrap,
              label: fieldName + ":" + sv, desc: realField, kind: "value",
            });
            if (items.length >= 8) break;
          }
        }
      }
    }
    return { token, start, end, kind, items: items.slice(0, 10) };
  }


  // ---------- Column visibility ----------
  loadColumns() {
    try {
      const raw = localStorage.getItem(COLS_KEY);
      if (!raw) return new Set(DEFAULT_VISIBLE);
      const arr = JSON.parse(raw);
      if (!Array.isArray(arr) || !arr.length) return new Set(DEFAULT_VISIBLE);
      return new Set(arr.filter((k) => ALL_COLUMNS.some((c) => c.key === k)));
    } catch { return new Set(DEFAULT_VISIBLE); }
  }
  saveColumns() {
    try { localStorage.setItem(COLS_KEY, JSON.stringify(Array.from(this.visibleColumns))); } catch {}
  }
  toggleColumn(key) {
    if (this.visibleColumns.has(key)) {
      if (this.visibleColumns.size <= 1) return;
      this.visibleColumns.delete(key);
    } else this.visibleColumns.add(key);
    this.saveColumns();
    this.announce(`Column ${key} ${this.visibleColumns.has(key) ? "shown" : "hidden"}. ${this.visibleColumns.size} visible.`);
    this._emit();
  }
  showAllColumns() {
    this.visibleColumns = new Set(ALL_COLUMNS.map((c) => c.key));
    this.saveColumns();
    this.announce("All columns visible.");
    this._emit();
  }
  resetColumns() {
    this.visibleColumns = new Set(DEFAULT_VISIBLE);
    this.saveColumns();
    this.announce("Columns reset to default.");
    this._emit();
  }
  visibleColumnDefs() {
    return ALL_COLUMNS.filter((c) => this.visibleColumns.has(c.key));
  }

  // ---------- Persisted row selection ----------
  loadSelected() {
    try { return localStorage.getItem(SEL_KEY) || null; } catch { return null; }
  }
  setSelectedId(id) {
    this.selectedId = id || null;
    try {
      if (id) localStorage.setItem(SEL_KEY, id);
      else localStorage.removeItem(SEL_KEY);
    } catch {}
    this._emit();
  }
  getRow(id) {
    if (!id) return null;
    return this.rows.get(id) || null;
  }

  // ---------- Named presets ----------
  loadPresets() {
    try {
      const raw = localStorage.getItem(PRESETS_KEY);
      const arr = raw ? JSON.parse(raw) : [];
      return Array.isArray(arr) ? arr : [];
    } catch { return []; }
  }
  savePresetsList() {
    try { localStorage.setItem(PRESETS_KEY, JSON.stringify(this.presets)); } catch {}
  }
  snapshotState() {
    const filters = {};
    for (const f of CATEGORICAL_FIELDS) filters[f] = Array.from(this.filters[f]);
    return {
      search: this.search,
      filters,
      sortConfig: this.sortConfig.map((s) => ({ ...s })),
      visibleColumns: Array.from(this.visibleColumns),
      paused: this.paused,
      dateRange: { ...this.dateRange },
    };
  }
  savePreset(name) {
    const n = (name || "").trim();
    if (!n) return;
    const snap = this.snapshotState();
    const existing = this.presets.findIndex((p) => p.name === n);
    const entry = { name: n, ts: Date.now(), snapshot: snap };
    if (existing >= 0) this.presets[existing] = entry;
    else this.presets.push(entry);
    this.savePresetsList();
    this.announce(`Preset saved: "${n}".`);
    this._emit();
  }
  loadPreset(name) {
    const p = this.presets.find((x) => x.name === name);
    if (!p) return;
    const s = p.snapshot || {};
    this.search = s.search || ""; this._searchPlan = parseSearchQuery(this.search);
    for (const f of CATEGORICAL_FIELDS) {
      this.filters[f] = new Set((s.filters && s.filters[f]) || []);
    }
    this.sortConfig = Array.isArray(s.sortConfig) ? s.sortConfig.map((x) => ({ ...x })) : [];
    if (Array.isArray(s.visibleColumns) && s.visibleColumns.length) {
      this.visibleColumns = new Set(s.visibleColumns.filter((k) => ALL_COLUMNS.some((c) => c.key === k)));
      this.saveColumns();
    }
    this.dateRange = s.dateRange ? { ...this.dateRange, ...s.dateRange } : this.dateRange;
    this._viewDirty = true;
    // Apply paused state without double-announce
    if (typeof s.paused === "boolean" && s.paused !== this.paused) {
      if (s.paused) this.pause(); else this.resume();
    }
    this.announce(`Preset loaded: "${name}".`);
    this._emit();
  }
  deletePreset(name) {
    const before = this.presets.length;
    this.presets = this.presets.filter((p) => p.name !== name);
    if (this.presets.length !== before) {
      this.savePresetsList();
      this.announce(`Preset deleted: "${name}".`);
      this._emit();
    }
  }

  // ---------- Shareable preset URLs ----------
  // Encodes a snapshot as base64url in the hash so a teammate can paste the
  // URL on another machine and land in the exact same demo state.
  _encodeSnapshot(snap) {
    const json = JSON.stringify(snap);
    const b64 = (typeof btoa === "function")
      ? btoa(unescape(encodeURIComponent(json)))
      : Buffer.from(json, "utf-8").toString("base64");
    return b64.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  _decodeSnapshot(s) {
    try {
      const b64 = String(s).replace(/-/g, "+").replace(/_/g, "/");
      const pad = b64.length % 4 ? b64 + "=".repeat(4 - (b64.length % 4)) : b64;
      const json = (typeof atob === "function")
        ? decodeURIComponent(escape(atob(pad)))
        : Buffer.from(pad, "base64").toString("utf-8");
      const obj = JSON.parse(json);
      return obj && typeof obj === "object" ? obj : null;
    } catch { return null; }
  }
  buildShareUrl(name) {
    const preset = name ? this.presets.find((p) => p.name === name) : null;
    const snap = preset ? preset.snapshot : this.snapshotState();
    const payload = { v: 1, name: preset ? preset.name : (name || "current"), s: snap };
    const enc = this._encodeSnapshot(payload);
    const base = (typeof window !== "undefined" && window.location)
      ? window.location.origin + window.location.pathname + window.location.search
      : "";
    return `${base}#preset=${enc}`;
  }
  applySharedSnapshot(encoded, opts = {}) {
    const obj = this._decodeSnapshot(encoded);
    if (!obj || !obj.s) return false;
    const name = obj.name || "Shared preset";
    if (opts.save !== false) {
      const entry = { name, ts: Date.now(), snapshot: obj.s };
      const idx = this.presets.findIndex((p) => p.name === name);
      if (idx >= 0) this.presets[idx] = entry; else this.presets.push(entry);
      this.savePresetsList();
    }
    // Apply directly to avoid double-announce from loadPreset path
    const s = obj.s;
    this.search = s.search || ""; this._searchPlan = parseSearchQuery(this.search);
    for (const f of CATEGORICAL_FIELDS) {
      this.filters[f] = new Set((s.filters && s.filters[f]) || []);
    }
    this.sortConfig = Array.isArray(s.sortConfig) ? s.sortConfig.map((x) => ({ ...x })) : [];
    if (Array.isArray(s.visibleColumns) && s.visibleColumns.length) {
      this.visibleColumns = new Set(s.visibleColumns.filter((k) => ALL_COLUMNS.some((c) => c.key === k)));
      this.saveColumns();
    }
    this.dateRange = s.dateRange ? { ...this.dateRange, ...s.dateRange } : this.dateRange;
    if (typeof s.paused === "boolean" && s.paused !== this.paused) {
      if (s.paused) this.pause(); else this.resume();
    }
    this._viewDirty = true;
    this.announce(`Shared preset loaded: "${name}".`);
    this._emit();
    return true;
  }

  // Restores a snapshot object directly (used for shared-preset rollback).
  // Mirrors loadPreset but takes a snapshot object instead of a saved name,
  // and lets the caller suppress the announcement during silent rollback.
  restoreSnapshot(s, opts = {}) {
    if (!s || typeof s !== "object") return false;
    this.search = s.search || ""; this._searchPlan = parseSearchQuery(this.search);
    for (const f of CATEGORICAL_FIELDS) {
      this.filters[f] = new Set((s.filters && s.filters[f]) || []);
    }
    this.sortConfig = Array.isArray(s.sortConfig) ? s.sortConfig.map((x) => ({ ...x })) : [];
    if (Array.isArray(s.visibleColumns) && s.visibleColumns.length) {
      this.visibleColumns = new Set(s.visibleColumns.filter((k) => ALL_COLUMNS.some((c) => c.key === k)));
      this.saveColumns();
    }
    this.dateRange = s.dateRange ? { ...this.dateRange, ...s.dateRange } : this.dateRange;
    if (typeof s.paused === "boolean" && s.paused !== this.paused) {
      if (s.paused) this.pause(); else this.resume();
    }
    this._viewDirty = true;
    if (opts.announce !== false) {
      this.announce(opts.message || "Previous view restored.");
    }
    this._emit();
    return true;
  }

  // Pure decoder (no side effects) so the UI can preview a shared payload
  // before deciding whether to apply it.
  decodeSharedSnapshot(encoded) {
    return this._decodeSnapshot(encoded);
  }




  // ---------- Alert rule tester ----------
  // Runs the current rule set against a candidate row and returns each
  // category with a trigger reason — used by the preview panel before save.
  testRowAgainstRules(row, rules) {
    const r = rules || this.alertRules;
    const status = row?.project_status;
    const roi = toNumber(row?.roi_percent);
    const budget = toNumber(row?.budget_usd);
    const savings = toNumber(row?.annual_savings_usd);
    const results = [
      {
        key: "fail",
        label: "Failed status",
        kind: "fail",
        active: !!r.failStatus,
        triggered: !!r.failStatus && status === "Failed",
        detail: `status = "${status ?? "—"}"`,
      },
      {
        key: "roi",
        label: `ROI < ${r.roiBelow}%`,
        kind: "fail",
        active: true,
        triggered: roi < r.roiBelow,
        detail: `roi = ${isFinite(roi) ? roi.toFixed(2) : "—"}%`,
      },
      {
        key: "budget",
        label: `Budget > $${Number(r.budgetAbove).toLocaleString()}`,
        kind: "warn",
        active: true,
        triggered: budget > r.budgetAbove,
        detail: `budget = $${budget.toLocaleString()}`,
      },
      {
        key: "savings",
        label: `Savings > $${Number(r.savingsAbove).toLocaleString()}`,
        kind: "good",
        active: true,
        triggered: savings > r.savingsAbove,
        detail: `savings = $${savings.toLocaleString()}`,
      },
    ];
    const matched = results.filter((x) => x.triggered && x.active);
    return { results, matched, enabled: !!r.enabled };
  }
}


export { ALL_COLUMNS as COLUMN_REGISTRY };

export const FUZZY_FIELDS_LIST = FUZZY_FIELDS;
export const CATEGORICAL_FIELDS_LIST = CATEGORICAL_FIELDS;
