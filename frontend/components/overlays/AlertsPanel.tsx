"use client";

import { motion } from "framer-motion";
import { useStore } from "@/lib/store/useStore";
import { STREAMING_EVENT_TYPES, type StreamingEventType } from "@/lib/types";
import PanelShell from "./PanelShell";

// All motions the avatar can play — used as the dropdown options in the alert
// configuration. Must match motions_catalog_skill.md.
const ALL_MOTIONS = [
  "wave", "nod", "bow", "wink", "yay", "bounce", "clap", "laugh",
  "dance", "goth_stance", "heart_hands", "surprise", "shy", "pose",
  "play_music", "singing", "powerup",
];

/**
 * Alerts panel — configure the random motion list the avatar picks from when
 * each streaming event type fires. E.g. for `new_subscriber` you might set
 * ["bounce", "yay", "wave"] and she'll randomly play one of those on each sub.
 *
 * The config is stored in the backend's JSON config (alerts.<event_type>) and
 * pushed via the websocket. Changes here are sent to the backend immediately.
 */
export default function AlertsPanel({ onClose }: { onClose: () => void }) {
  const alerts = useStore((s) => s.backendConfig.alerts) ?? {};

  const toggle = (eventType: StreamingEventType, motion: string) => {
    const cur = new Set(alerts[eventType] ?? []);
    if (cur.has(motion)) cur.delete(motion);
    else cur.add(motion);
    // Push the new list to the backend via the runtime.
    fetch("/api/config/alerts." + eventType, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(Array.from(cur)),
    }).catch(() => {});
    // Optimistic local update
    useStore.getState().applyBackendConfig({
      alerts: { ...alerts, [eventType]: Array.from(cur) },
    });
  };

  return (
    <PanelShell title="🔔 Alerts" onClose={onClose} className="w-[360px]">
      <div className="mb-2 text-xs text-white/55">
        For each event type, pick the motions she can randomly choose from when
        it fires. She'll play one on each event.
      </div>
      <div className="space-y-3">
        {STREAMING_EVENT_TYPES.map((evt) => {
          const cur = alerts[evt] ?? [];
          return (
            <div key={evt} className="rounded-lg bg-white/5 p-2 ring-1 ring-white/10">
              <div className="mb-1 text-xs font-semibold uppercase tracking-wide text-ui-pink/80">
                {_label(evt)}
              </div>
              <div className="flex flex-wrap gap-1">
                {ALL_MOTIONS.map((m) => {
                  const on = cur.includes(m);
                  return (
                    <button
                      key={m}
                      onClick={() => toggle(evt, m)}
                      className={`rounded-full px-2 py-0.5 text-[0.65rem] transition ${
                        on
                          ? "bg-ui-pink/25 text-ui-pink ring-1 ring-ui-pink/40"
                          : "bg-white/5 text-white/55 ring-1 ring-white/10 hover:bg-white/10"
                      }`}
                    >
                      {m}
                    </button>
                  );
                })}
              </div>
              {cur.length === 0 && (
                <div className="mt-1 text-[0.6rem] text-amber-300/70">
                  No motions selected — she'll use her default animation.
                </div>
              )}
            </div>
          );
        })}
      </div>
    </PanelShell>
  );
}

function _label(t: string): string {
  return t.replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());
}
