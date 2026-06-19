"use client";

import { useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import { useStore } from "@/lib/store/useStore";

/**
 * Alert popup overlay — shows a full-screen (center) animated popup when a
 * streaming event arrives via the websocket. The backend pushes an
 * `overlay_update` message with `overlay: "alert_popup"`; the runtime sets
 * `alertPopup` in the store; this component renders it + auto-clears after
 * the configured duration.
 *
 * The popup shows the event type + username + the motion that was triggered
 * (so the user can see what just happened). Styled after streamer alert
 * overlays (Neuro-sama, Ironmouse).
 */
export default function AlertPopupOverlay() {
  const popup = useStore((s) => s.alertPopup);
  const clear = useStore((s) => s.clearAlertPopup);

  useEffect(() => {
    if (!popup) return;
    const ms = Math.max(0, popup.until - Date.now());
    const id = setTimeout(clear, ms + 100);
    return () => clearTimeout(id);
  }, [popup, clear]);

  return (
    <AnimatePresence>
      {popup && (
        <motion.div
          key={popup.id}
          initial={{ opacity: 0, scale: 0.85, y: 30 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.9, y: -10 }}
          transition={{ type: "spring", stiffness: 220, damping: 22 }}
          className="pointer-events-none absolute left-1/2 top-1/3 z-30 -translate-x-1/2 -translate-y-1/2"
        >
          <div className="glass rounded-3xl px-8 py-6 text-center shadow-2xl ring-2 ring-ui-pink/40">
            <div className="text-[0.65rem] font-bold uppercase tracking-[0.2em] text-ui-pink">
              {_eventLabel(popup.eventType)}
            </div>
            <div className="mt-1 text-2xl font-bold text-white">
              @{popup.username}
            </div>
            {popup.motion && (
              <div className="mt-1 text-xs text-white/55">
                motion: <span className="text-ui-teal">{popup.motion}</span>
              </div>
            )}
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function _eventLabel(t: string): string {
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
