"use client";

import { motion } from "framer-motion";
import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import { CAMERA_ANGLES, type CameraAngle } from "@/lib/types";
import PanelShell from "./PanelShell";

/**
 * Camera controls panel — switch between the 3 default streamer angles,
 * toggle free-camera mode (drag-orbit / wheel-zoom / right-drag-pan),
 * or cycle through angles with the keyboard.
 */
export default function CameraPanel({ onClose }: { onClose: () => void }) {
  const cameraAngle = useStore((s) => s.cameraAngle);
  const freeCamera = useStore((s) => s.freeCamera);
  const setFreeCamera = useStore((s) => s.setFreeCamera);
  const setCameraAngle = useStore((s) => s.setCameraAngle);
  const resetCameraAdjust = useStore((s) => s.resetCameraAdjust);
  const cycleCamera = useStore((s) => s.cycleCamera);
  const autoCycle = useStore((s) => !!s.backendConfig.camera?.auto_cycle);

  const pick = (a: CameraAngle) => {
    if (freeCamera) setFreeCamera(false);
    runtime.setCamera(a);
  };

  // Description for each angle — same labels the streamer community uses.
  const meta: Record<CameraAngle, { icon: string; label: string; desc: string }> = {
    full: {
      icon: "🧍",
      label: "Full Body",
      desc: "Whole body fits with headroom — the establishing shot.",
    },
    upper: {
      icon: " shoulders",
      label: "Mid → Head",
      desc: "Mid-torso up — the talking-head cam.",
    },
    corner: {
      icon: "💬",
      label: "Corner / Facecam",
      desc: "Tight on head + shoulders — streamer facecam framing.",
    },
  };

  return (
    <PanelShell title="🎥 Camera" onClose={onClose} className="w-[300px]">
      {/* Default angles */}
      <div className="mb-3">
        <h3 className="mb-1.5 text-[0.65rem] font-semibold uppercase tracking-wide text-ui-pink/80">
          Default Angles
        </h3>
        <div className="space-y-1.5">
          {CAMERA_ANGLES.map((a) => {
            const active = !freeCamera && cameraAngle === a;
            const m = meta[a];
            return (
              <button
                key={a}
                onClick={() => pick(a)}
                className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ring-1 ${
                  active
                    ? "bg-ui-teal/20 text-ui-teal ring-ui-teal/50"
                    : "bg-white/5 text-white/85 ring-white/10 hover:bg-white/10"
                }`}
              >
                <span className="text-xl">{m.icon}</span>
                <span className="flex-1">
                  <div className="font-semibold">{m.label}</div>
                  <div className="text-[0.65rem] text-white/50">{m.desc}</div>
                </span>
                {active && <span className="text-[0.6rem] uppercase tracking-wide text-ui-teal">on</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* Free camera mode */}
      <div className="mb-3 border-t border-white/10 pt-3">
        <button
          onClick={() => setFreeCamera(!freeCamera)}
          className={`flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-sm transition ring-1 ${
            freeCamera
              ? "bg-ui-pink/20 text-ui-pink ring-ui-pink/50"
              : "bg-white/5 text-white/85 ring-white/10 hover:bg-white/10"
          }`}
        >
          <motion.span
            animate={freeCamera ? { rotate: [0, 360] } : {}}
            transition={{ duration: 4, repeat: Infinity, ease: "linear" }}
            className="text-xl"
          >
            🎮
          </motion.span>
          <span className="flex-1">
            <div className="font-semibold">Free Camera</div>
            <div className="text-[0.65rem] text-white/50">Drag to orbit · wheel to zoom · right-drag to pan</div>
          </span>
          {freeCamera && <span className="text-[0.6rem] uppercase tracking-wide text-ui-pink">on</span>}
        </button>
        {freeCamera && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            className="mt-2 rounded-lg bg-black/30 p-2 text-[0.65rem] text-white/55"
          >
            <div className="mb-1 font-semibold text-white/75">Controls</div>
            <ul className="space-y-0.5">
              <li>• <kbd className="rounded bg-white/10 px-1">Left-drag</kbd> orbit around Rikumi</li>
              <li>• <kbd className="rounded bg-white/10 px-1">Right-drag</kbd> pan the look-at point</li>
              <li>• <kbd className="rounded bg-white/10 px-1">Wheel</kbd> zoom in / out</li>
              <li>• Camera stays where you leave it until you turn free mode off</li>
            </ul>
            <button
              onClick={() => {
                setFreeCamera(false);
                setCameraAngle("upper");
              }}
              className="mt-2 w-full rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/85 hover:bg-white/20"
            >
              Reset to default cam
            </button>
          </motion.div>
        )}
      </div>

      {/* Auto-cycle mode */}
      <div className="mb-3 border-t border-white/10 pt-3">
        <h3 className="mb-1.5 text-[0.65rem] font-semibold uppercase tracking-wide text-ui-pink/80">
          Auto Mode
        </h3>
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-white/70">Cycle angles automatically</span>
          <button
            onClick={() => {
              const next = !autoCycle;
              fetch("/api/config/camera.auto_cycle", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(next) }).catch(() => {});
              useStore.getState().applyBackendConfig({ camera: { auto_cycle: next } });
            }}
            className={`relative h-5 w-9 rounded-full transition ${
              autoCycle ? "bg-ui-pink" : "bg-white/20"
            }`}
            role="switch"
            aria-checked={autoCycle}
          >
            <span
              className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${
                autoCycle ? "left-4" : "left-0.5"
              }`}
            />
          </button>
        </div>
        <div className="mt-1 text-[0.65rem] text-white/45">
          When on, the cam cycles through all three angles every ~15s. Dancing always forces full-body.
        </div>
      </div>

      {/* Quick actions */}
      <div className="flex gap-2 border-t border-white/10 pt-3">
        <button
          onClick={cycleCamera}
          className="flex-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/85 hover:bg-white/20"
        >
          ⟳ Cycle
        </button>
        <button
          onClick={resetCameraAdjust}
          className="flex-1 rounded-lg bg-white/10 px-3 py-1.5 text-xs text-white/85 hover:bg-white/20"
        >
          ⤾ Reset zoom/pan
        </button>
      </div>

      <div className="mt-2 text-[0.6rem] leading-snug text-white/35">
        Shortcuts: <kbd className="rounded bg-white/10 px-1">Alt+↑↓</kbd> zoom ·{" "}
        <kbd className="rounded bg-white/10 px-1">Ctrl+arrows</kbd> pan
      </div>
    </PanelShell>
  );
}
