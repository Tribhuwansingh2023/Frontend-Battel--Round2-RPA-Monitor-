// Lightweight singleton telemetry for VirtualGrid render/scroll timings.
// VirtualGrid records render durations; PerfPanel subscribes and renders them.

const state = {
  lastRenderMs: 0,
  avgRenderMs: 0,
  worstRenderMs: 0,
  renderCount: 0,
  rowsRendered: 0,
  // Scroll-burst telemetry: time spent inside onScroll handlers per second.
  scrollEvents: 0,
  scrollMsWindow: 0,    // ms of scroll work accumulated in the last 1s window
  scrollEventsWindow: 0,
  lastScrollAt: 0,
  windowStart: 0,
};
const samples = [];
const subs = new Set();

function emit() {
  for (const fn of subs) {
    try { fn(state); } catch {}
  }
}

function rollWindow(now) {
  if (!state.windowStart) state.windowStart = now;
  if (now - state.windowStart >= 1000) {
    state.scrollMsWindow = state._accMs || 0;
    state.scrollEventsWindow = state._accEv || 0;
    state._accMs = 0;
    state._accEv = 0;
    state.windowStart = now;
  }
}

export const gridPerf = {
  subscribe(fn) {
    subs.add(fn);
    return () => subs.delete(fn);
  },
  recordRender(ms, rowCount) {
    state.lastRenderMs = ms;
    state.rowsRendered = rowCount;
    state.renderCount += 1;
    if (ms > state.worstRenderMs) state.worstRenderMs = ms;
    samples.push(ms);
    if (samples.length > 60) samples.shift();
    state.avgRenderMs = samples.reduce((a, b) => a + b, 0) / samples.length;
    emit();
  },
  recordScroll(ms) {
    const now = performance.now();
    state.lastScrollAt = now;
    state.scrollEvents += 1;
    state._accMs = (state._accMs || 0) + ms;
    state._accEv = (state._accEv || 0) + 1;
    rollWindow(now);
    emit();
  },
  resetWorst() {
    state.worstRenderMs = 0;
    emit();
  },
  get() {
    return state;
  },
};
