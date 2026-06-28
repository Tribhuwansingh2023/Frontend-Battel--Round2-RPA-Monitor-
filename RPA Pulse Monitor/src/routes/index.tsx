import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import App from "../components/App.jsx";

export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { title: "RPA Monitor · High-Density Enterprise Stream" },
      { name: "description", content: "Real-time virtualized monitor for 50k+ streamed RPA project records." },
    ],
  }),
  component: Index,
});

function Index() {
  // Client-only mount — App relies on window.initializeRpaStream
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return <div className="app-boot">Booting stream…</div>;
  return <App />;
}
