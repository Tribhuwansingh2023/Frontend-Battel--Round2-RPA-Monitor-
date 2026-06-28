<div align="center">
  <h1>🚀 RPA Pulse Monitor</h1>
  <p><strong>Enterprise-Grade Telemetry Orchestration & High-Density Virtualization</strong></p>
  <p>
    <img src="https://img.shields.io/badge/Architecture-State_Engine-blue?style=for-the-badge" alt="Architecture" />
    <img src="https://img.shields.io/badge/Performance-60_FPS-success?style=for-the-badge" alt="Performance" />
    <img src="https://img.shields.io/badge/Security-CSV_Injection_Patched-brightgreen?style=for-the-badge" alt="Security" />
  </p>
</div>

---

## 🌟 Executive Summary

**RPA Pulse Monitor** is a highly optimized, client-side enterprise control terminal engineered to visualize, filter, and orchestrate continuous telemetry data from a Worldwide Robotic Process Automation (RPA) Database. 

Designed under strict engineering constraints—specifically the **complete prohibition of external data-grid or virtualization libraries**—this application represents a masterclass in low-level frontend engineering. It processes an unstoppable real-time network firehose (updating every 200ms) without dropping frames, blocking the main thread, or leaking browser memory.

---

## 🏗️ Core Architecture & Engineering Paradigms

### 1. Decoupled State Engine `O(1)`
Standard React state (`useState`/`useReducer`) is incapable of handling high-frequency data mutations without causing catastrophic layout thrashing. 
- We implemented a **Custom State Engine (`StateEngine.js`)** that acts as the single source of truth.
- Data ingestion utilizes an `O(1)` Map-based update pattern, bypassing the React render loop entirely during the data mutation phase.
- React components subscribe to the engine and are notified via batched observer patterns, ensuring UI reconciliation only occurs when mathematically necessary.

### 2. Custom DOM Node Recycler (Zero-Dependency Virtualization)
To render a dense matrix of 500+ concurrent rows without third-party libraries (like `react-window` or `ag-grid`), we built a proprietary virtualization engine:
- **Fixed DOM Footprint:** The DOM contains only a fixed count of HTML row nodes matching the user's physical viewport height plus a small overscan margin.
- **Data Mutation over DOM Mutation:** Instead of mounting/unmounting components during scroll events, the recycler swaps the inner text values dynamically as the user scrolls.
- **Frame Syncing:** Scroll events are coalesced and debounced using native Web APIs (`requestAnimationFrame` and `ResizeObserver`), locking the application to a fluid **60 FPS** profile.

### 3. Asynchronous Data Export & Enterprise Security
- **Web Worker Offloading:** Compiling massive data arrays into CSV formats blocks the main thread. We engineered a background Web Worker (`csvExportWorker.js`) to completely offload data processing, ensuring zero UI freezing during exports.
- **CSV Injection Mitigation:** Enterprise systems are vulnerable to payload injections via spreadsheet macros. Our custom sanitization layer aggressively intercepts malicious formula characters (`=`, `+`, `-`, `@`, `\t`, `\r`) and prefixes them with a tab character, completely neutralizing execution in Excel/Sheets. Explicit UTF-8 BOM encoding guarantees international character compatibility.

### 4. Memory Management & Garbage Collection Mitigation
- **Chart.js Instance Handling:** The Frozen Stream Analytics Dashboard dynamically generates charts. To prevent heap retention bloat, the application strictly tracks and `.destroy()`s chart instances upon unmounting.
- **Object Pooling:** By utilizing the DOM node recycler, we dramatically reduce the allocation and deallocation of JavaScript objects, mitigating aggressive Garbage Collection (GC) pauses that typically stutter real-time dashboards.

---

## ⚡ Advanced Feature Set

- **High-Density KPIs:** A top-row strip calculating running sums (Total Rows, Active Robots, Cumulative Savings) updating dynamically every 200ms.
- **Multi-Layered Sorter:** A compound sorting engine allowing shift-click multi-sorts that compute priority trees within the 200ms delivery tick window.
- **Multi-Field Fuzzy Search:** A sophisticated string parser capable of matching complex, out-of-order partial strings concurrently across text fields.
- **Pipeline Buffer Control:** A global 'Pause/Play' lock. The UI freezes seamlessly for operator analysis while the background engine safely queues incoming anomaly chunks.
- **Isolated Row Inspector:** A rich-text viewport panel that parses and categorizes relational attributes of specific project strings upon selection.
- **Financial & Numeric Sanitation:** Strict parsing, clamping, and local financial formatting for raw unformatted string data.

---

## 📂 Project Structure

```text
📦 RPA Pulse Monitor
 ┣ 📂 public
 ┃ ┣ 📜 csvExportWorker.js    # Off-thread CSV compilation logic
 ┃ ┗ 📜 automation_projects.csv
 ┣ 📂 src
 ┃ ┣ 📂 components
 ┃ ┃ ┣ 📜 App.jsx             # Main application shell
 ┃ ┃ ┣ 📜 VirtualGrid.jsx     # Custom DOM Node Recycler
 ┃ ┃ ┣ 📜 AnalyticsOverlay.jsx# Frozen stream Chart.js visualizations
 ┃ ┃ ┣ 📜 RowInspector.jsx    # Isolated telemetry deep-dive panel
 ┃ ┃ ┗ ...
 ┃ ┣ 📂 engine
 ┃ ┃ ┗ 📜 StateEngine.js      # O(1) Decoupled Data Mutator
 ┃ ┣ 📂 lib
 ┃ ┃ ┣ 📜 snapshotExport.js   # Secure CSV parsing & BOM encoding
 ┃ ┃ ┗ 📜 gridPerf.js         # Rendering telemetry diagnostics
 ┃ ┗ 📜 styles.css            # Vanilla CSS styling (Zero UI frameworks)
 ┣ 📜 package.json            
 ┗ 📜 vite.config.ts          # Vite bundler configuration
```

---

## 🚀 Deployment & Usage

**Prerequisites:** Node.js 18+

1. **Clone & Install**
   ```bash
   git clone <repository-url>
   cd "RPA Pulse Monitor"
   npm install
   ```

2. **Boot the Terminal**
   ```bash
   npm run dev
   ```

3. **Access the Stream**
   Navigate to `http://localhost:5173` to initialize the High-Density Enterprise Stream.

---
*Architected for maximum rendering durability, memory efficiency, and real-time observability.*