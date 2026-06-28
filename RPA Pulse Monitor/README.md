# 🚀 RPA Pulse Monitor 

> **A Next-Generation, High-Density Monitoring Dashboard for Robotic Process Automation (RPA).** 

Built for performance, scalability, and unparalleled observability, **RPA Pulse Monitor** empowers operational teams to track thousands of concurrent RPA bots in real-time without breaking a sweat.

---

## 🌟 Hackathon Wow-Factors
We designed RPA Pulse to go beyond traditional dashboards. Here is what makes it a winning solution:
- **Ultra High-Density Grid:** Uses advanced virtualization (`VirtualGrid.jsx`) to smoothly render thousands of rows of real-time bot data without DOM lag.
- **Time Travel Debugging:** Unprecedented capability to step back in time (`TimeTravel.jsx`) and replay exactly what your bot fleet was doing during an anomaly.
- **Real-time Analytics & KPIs:** Instant insights layered directly over your operational data (`AnalyticsOverlay.jsx`, `KpiDashboard.jsx`).
- **Dynamic Alerting Engine:** Not just static rules! Test alerts dynamically (`AlertRuleTester.jsx`) before deploying them to production.
- **Enterprise-ready UI:** A highly polished, accessible, and theme-able interface built with Radix UI and Tailwind CSS.

---

## ✨ Key Features
- **📊 Real-Time Metrics:** Live KPI tracking of bot health, success rates, and queue times.
- **🔍 Deep Row Inspection:** Slide-out drawers and detailed inspectors for granular per-bot logs.
- **⏱️ Date & Range Filters:** Advanced contextual filtering to drill down on specific timeframes.
- **💾 Presets & Snapshots:** Save your favorite dashboard layouts or export data snapshots seamlessly.
- **🚀 Demo Mode:** Built-in simulation to showcase capabilities without needing a live backend connection.

---

## 🛠️ Tech Stack
This project utilizes the absolute cutting-edge of the React ecosystem:
- **Core:** [React 19](https://react.dev/) + [Vite](https://vitejs.dev/)
- **Routing:** [TanStack Router](https://tanstack.com/router)
- **Styling:** [Tailwind CSS v4](https://tailwindcss.com/) + `tw-animate-css`
- **UI Components:** [Radix UI](https://www.radix-ui.com/) (Unstyled, accessible primitives) + `lucide-react`
- **Data Viz:** [Recharts](https://recharts.org/) + [Chart.js](https://www.chartjs.org/)
- **State Management:** [React Hook Form](https://react-hook-form.com/) + [Zod](https://zod.dev/)

---

## 🚀 Getting Started

Follow these steps to run **RPA Pulse Monitor** locally.

### 1. Prerequisites
Ensure you have Node.js (v18+) and your favorite package manager installed (npm, yarn, pnpm, or bun).

### 2. Installation
Clone the repository and install dependencies:
```bash
git clone <repository-url>
cd "RPA Pulse Monitor"
npm install
# or
bun install
```

### 3. Environment Variables
Create a `.env` file in the root directory. 

⚠️ **CRITICAL: NEVER COMMIT REAL KEYS TO SOURCE CONTROL.** 
Below is a template for the `.env` file. Only use dummy/placeholder values in this document.

```env
# .env (Example)

# Base URL for the RPA metrics API
VITE_API_BASE_URL="http://localhost:3000/api/v1"

# Telemetry / Analytics Keys
VITE_TELEMETRY_KEY="your-fake-telemetry-key-here"

# Feature Toggles
VITE_ENABLE_DEMO_MODE="true"
VITE_ENABLE_TIME_TRAVEL="true"
```

### 4. Run the Development Server
```bash
npm run dev
# or
bun run dev
```
Navigate to `http://localhost:5173` in your browser to see the dashboard in action!

---

## 📂 Project Structure

```text
📦 RPA Pulse Monitor
 ┣ 📂 src
 ┃ ┣ 📂 components      # Highly modular UI components (Grid, Charts, Filters)
 ┃ ┃ ┣ 📂 ui            # Reusable base primitives
 ┃ ┃ ┣ 📜 VirtualGrid.jsx
 ┃ ┃ ┣ 📜 TimeTravel.jsx
 ┃ ┃ ┗ ...
 ┃ ┣ 📂 routes          # TanStack Router page definitions
 ┃ ┣ 📂 hooks           # Custom React hooks for shared logic
 ┃ ┣ 📂 lib             # Utilities and helpers
 ┃ ┣ 📜 App.jsx         # Main application shell
 ┃ ┗ 📜 styles.css      # Global styles and Tailwind configuration
 ┣ 📜 package.json      # Dependencies and scripts
 ┗ 📜 vite.config.ts    # Vite bundler configuration
```

---

## 🤝 Contributing
Feel free to open issues or submit pull requests if you want to improve the monitor!

---

## 📜 License
This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---
*Built with ❤️ for the Hackathon!*
