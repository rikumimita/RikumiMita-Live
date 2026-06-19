"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import ZacharyBinx from "@/components/avatar/ZacharyBinx";
import Background from "@/components/backgrounds/Background";
import ChatPanel from "@/components/chat/ChatPanel";
import ControlsBar, { type PanelId } from "@/components/overlays/ControlsBar";
import CameraPanel from "@/components/overlays/CameraPanel";
import AlertsPanel from "@/components/overlays/AlertsPanel";
import OverlaysPanel from "@/components/overlays/OverlaysPanel";
import Confetti from "@/components/overlays/Confetti";
import DancePopup from "@/components/overlays/DancePopup";
import DebugOverlay from "@/components/overlays/DebugOverlay";
import EventSimulator from "@/components/overlays/EventSimulator";
import SettingsPanel from "@/components/overlays/SettingsPanel";
import MotionsPanel from "@/components/overlays/MotionsPanel";
import StreamHud from "@/components/overlays/StreamHud";
import AlertPopupOverlay from "@/components/overlays/AlertPopupOverlay";
import OverlayThemeApplier from "@/components/overlays/OverlayThemeApplier";
import TopicBar from "@/components/overlays/TopicBar";
import TransformFX from "@/components/overlays/TransformFX";
import VoiceIndicator from "@/components/overlays/VoiceIndicator";
import { useShortcuts } from "@/components/overlays/useShortcuts";
import { runtime } from "@/lib/runtime/runtime";
import { useRikumiRuntime } from "@/lib/runtime/useRikumiRuntime";
import { useStore } from "@/lib/store/useStore";

// WebGL VRM is client-only (three.js touches window); SVG fallback lives inside it.
const VRMAvatar = dynamic(() => import("@/components/avatar/VRMAvatar"), { ssr: false });
const CornerCam = dynamic(() => import("@/components/avatar/CornerCam"), { ssr: false });

/**
 * The single full-viewport stage: background + Rikumi + Zachary, with the
 * streamer-style main bar at the bottom and optional overlays.
 *
 * Layout (default — designed to drop into an OBS browser source):
 *   - Background: transparent (so the OBS scene shows through).
 *   - Avatar: centered, full body.
 *   - Main bar: bottom center (always visible by default).
 *   - All other overlays (top HUD, chat, corner cam, voice indicator, event
 *     popups): OFF by default. Enable them in Settings → Overlays.
 *   - Topic bar: bottom, just above the main bar (shown when autonomous host
 *     is active + has a current topic).
 *
 * Side panels (settings, camera, alerts, overlays, dance, stream-deck, sim):
 * float in from the right when opened. Each one is a draggable, minimizable
 * frosted window.
 */
export default function Stage() {
  useRikumiRuntime();
  useShortcuts();
  const settings = useStore((s) => s.settings);
  const overlaysVisible = useStore((s) => s.overlaysVisible);
  const debugEnabled = useStore((s) => s.debugEnabled);
  const autonomousHost = useStore((s) => s.autonomousHost);
  const autonomousTopic = useStore((s) => s.autonomousTopic);
  const cameraAngle = useStore((s) => s.cameraAngle);
  const freeCamera = useStore((s) => s.freeCamera);
  const isDancing = useStore((s) => s.isDancing);
  const [panel, setPanel] = useState<PanelId>("none");

  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  useEffect(() => {
    if (process.env.NODE_ENV !== "production") {
      (window as unknown as { rikumi: unknown }).rikumi = { store: useStore, runtime };
    }
  }, []);

  // Subtle gaze tracking from the cursor (throttled to ~20fps)
  const lastGaze = useRef(0);
  useEffect(() => {
    const onMove = (e: MouseEvent) => {
      const now = performance.now();
      if (now - lastGaze.current < 50) return;
      lastGaze.current = now;
      const st = useStore.getState();
      if (st.speaking) return;
      const nx = Math.round(((e.clientX / window.innerWidth - 0.5) * 2) * 100) / 100;
      const ny = Math.round(((e.clientY / window.innerHeight - 0.5) * 1.2) * 100) / 100;
      st.setGaze(nx, ny);
    };
    window.addEventListener("mousemove", onMove);
    return () => window.removeEventListener("mousemove", onMove);
  }, []);

  if (!mounted) return <main className="h-screen w-screen bg-transparent" />;

  // Determine which overlays to show based on user settings + backend config.
  const showTopHud = settings.showTopHud;
  const showChat = settings.showChatPanel;
  const showVoice = settings.showVoiceIndicator;
  // Corner cam is enabled → hide the main avatar (the inset IS the avatar view).
  const showCornerCam = settings.showCornerCam && !freeCamera && !isDancing;
  const showMainAvatar = !showCornerCam;
  // Stream Deck is always available — no enable/disable toggle (per spec).
  const showEventPopups = settings.showEventPopups;
  const showZachary = settings.showZachary && !showCornerCam;
  const showTopicBar = autonomousHost && !!autonomousTopic;

  return (
    <main className="relative h-screen w-screen overflow-hidden">
      {/* Apply overlay theme CSS variables */}
      <OverlayThemeApplier />

      {/* SCENE (always visible, even with overlays off — clean for OBS) */}
      <Background />

      <div className="absolute inset-0">
        {showMainAvatar && <VRMAvatar />}
      </div>

      {showZachary && (
        <div className="absolute bottom-[12%] right-[8%]">
          <ZacharyBinx />
        </div>
      )}

      <Confetti />
      <TransformFX />

      {/* OVERLAYS — each element is independently toggleable in Settings → Overlays.
          The main bar at the bottom is always visible (it's the primary control). */}
      <AnimatePresence>
        {overlaysVisible && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="pointer-events-none absolute inset-0 z-30"
          >
            {/* Top HUD — LIVE indicator + clock + uptime (optional) */}
            {showTopHud && <StreamHud />}

            {/* Voice indicator (optional) */}
            {showVoice && (
              <div className="pointer-events-none absolute left-1/2 top-6 -translate-x-1/2">
                <VoiceIndicator />
              </div>
            )}

            {/* Chat panel — bottom-left (optional) */}
            {showChat && (
              <div className="absolute bottom-20 left-4">
                <ChatPanel />
              </div>
            )}

            {/* Corner inset cam — bottom-right facecam (optional) */}
            {showCornerCam && <CornerCam />}

            {/* Alert popup — center screen when a streaming event arrives (optional) */}
            {showEventPopups && <AlertPopupOverlay />}

            {/* Debug overlay (optional) */}
            {debugEnabled && (
              <div className="absolute right-4 top-20">
                <DebugOverlay />
              </div>
            )}

            {/* Side panels (right side, above the main bar) */}
            <div className="absolute bottom-20 right-4 max-h-[70vh] overflow-visible">
              {panel === "settings" && <SettingsPanel onClose={() => setPanel("none")} />}
              {panel === "camera" && <CameraPanel onClose={() => setPanel("none")} />}
              {panel === "alerts" && <AlertsPanel onClose={() => setPanel("none")} />}
              {panel === "overlays" && <OverlaysPanel onClose={() => setPanel("none")} />}
              {panel === "motions" && <MotionsPanel onClose={() => setPanel("none")} />}
              {panel === "simulator" && <EventSimulator onClose={() => setPanel("none")} />}
              {panel === "dance" && <DancePopup onClose={() => setPanel("none")} />}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Topic bar — bottom, just above the main bar (only when autonomous host is active) */}
      {overlaysVisible && showTopicBar && <TopicBar />}

      {/* MAIN BAR — bottom center. Hidden when overlays are toggled off (Esc / 👁 button).
          Press Esc again to bring it (and all overlays) back. */}
      {overlaysVisible && settings.showControlsBar && (
        <div className="absolute bottom-3 left-1/2 z-40 -translate-x-1/2">
          <ControlsBar activePanel={panel} onOpen={setPanel} />
        </div>
      )}
    </main>
  );
}
