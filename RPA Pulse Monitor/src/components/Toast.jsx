import { useEffect, useRef, useState } from "react";

let _id = 0;

export default function Toast() {
  const [toasts, setToasts] = useState([]);
  // Track every dismissal timeout so we can clear them on unmount and
  // avoid setState on an unmounted component (a classic small leak).
  const timersRef = useRef(new Map());

  useEffect(() => {
    const onToast = (e) => {
      const d = e?.detail || {};
      const id = ++_id;
      const t = {
        id,
        kind: d.kind || "info",
        text: String(d.text || ""),
        ttl: Number(d.ttl) || 3200,
      };
      setToasts((arr) => [...arr, t]);
      const tid = setTimeout(() => {
        timersRef.current.delete(id);
        setToasts((arr) => arr.filter((x) => x.id !== id));
      }, t.ttl);
      timersRef.current.set(id, tid);
    };
    window.addEventListener("rpa:toast", onToast);
    return () => {
      window.removeEventListener("rpa:toast", onToast);
      timersRef.current.forEach((tid) => clearTimeout(tid));
      timersRef.current.clear();
    };
  }, []);

  if (!toasts.length) return null;
  return (
    <div className="toast-stack" role="region" aria-label="Notifications">
      {toasts.map((t) => (
        <div
          key={t.id}
          className={`toast toast-${t.kind}`}
          role="status"
          aria-live="polite"
        >
          <span className="toast-dot" aria-hidden="true" />
          <span className="toast-text" style={{ whiteSpace: "pre-line" }}>{t.text}</span>
          <button
            className="toast-x"
            onClick={() => setToasts((arr) => arr.filter((x) => x.id !== t.id))}
            aria-label="Dismiss notification"
          >
            ✕
          </button>
        </div>
      ))}
    </div>
  );
}

export function toast(text, kind = "info", ttl = 3200) {
  try {
    window.dispatchEvent(new CustomEvent("rpa:toast", { detail: { text, kind, ttl } }));
  } catch {}
}
