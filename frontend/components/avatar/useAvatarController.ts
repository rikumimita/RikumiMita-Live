"use client";

import { useEffect, useRef, useState } from "react";
import type { AnimationName } from "@/lib/types";
import { useStore } from "@/lib/store/useStore";

/** One-shot action durations (ms). `sleep` persists until a wake/activity. */
export const ACTION_DURATIONS: Record<AnimationName, number> = {
  wave: 1800,
  dance: 3200,
  clap: 1600,
  bounce: 1400,
  nod: 1300,
  wink: 950,
  bow: 1700,
  goth_stance: 2600,
  heart_hands: 2400,
  surprise: 1500,
  sleep: 0,
  wake: 1200,
  laugh: 1900,
  play_music: 3400,
  custom: 1600,
};

/**
 * Runs the avatar's "life": irregular blinking, idle micro-glances, the idle→sleepy
 * timer, and the lifecycle of one-shot actions (auto-clearing them when finished).
 * Returns the transient blink flag; everything else lives in the store.
 */
export function useAvatarController() {
  const [blink, setBlink] = useState(false);
  const blinkTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const actionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // ── Irregular blinking ──
  useEffect(() => {
    let cancelled = false;
    const scheduleBlink = () => {
      const delay = 2200 + Math.random() * 4200;
      blinkTimer.current = setTimeout(() => {
        if (cancelled) return;
        setBlink(true);
        // double-blink occasionally
        const isDouble = Math.random() > 0.78;
        setTimeout(() => {
          setBlink(false);
          if (isDouble) {
            setTimeout(() => setBlink(true), 110);
            setTimeout(() => setBlink(false), 230);
          }
        }, 120);
        scheduleBlink();
      }, delay);
    };
    scheduleBlink();
    return () => {
      cancelled = true;
      if (blinkTimer.current) clearTimeout(blinkTimer.current);
    };
  }, []);

  // ── idle / active state machine (no sleep mode — she just idles) ──
  useEffect(() => {
    const id = setInterval(() => {
      const s = useStore.getState();
      const busy = s.speaking || !!s.currentAction;
      const next = busy ? "active" : "idle";
      if (next !== s.avatarState) s.setAvatarState(next);
    }, 1000);
    return () => clearInterval(id);
  }, []);

  // ── Idle micro-glances ──
  useEffect(() => {
    const id = setInterval(() => {
      const s = useStore.getState();
      if (s.speaking || s.currentAction) return;
      if (Math.random() > 0.5) {
        s.setGaze((Math.random() - 0.5) * 1.1, (Math.random() - 0.5) * 0.5);
        setTimeout(() => useStore.getState().setGaze(0, 0), 1100 + Math.random() * 900);
      }
    }, 3800);
    return () => clearInterval(id);
  }, []);

  // ── One-shot action auto-clear ──
  const currentAction = useStore((s) => s.currentAction);
  const actionNonce = useStore((s) => s.actionNonce);
  useEffect(() => {
    if (!currentAction) return;
    if (actionTimer.current) clearTimeout(actionTimer.current);
    if (currentAction === "sleep") return; // persists
    const dur = ACTION_DURATIONS[currentAction] ?? 1600;
    actionTimer.current = setTimeout(() => {
      useStore.getState().clearAction();
    }, dur);
    return () => {
      if (actionTimer.current) clearTimeout(actionTimer.current);
    };
  }, [currentAction, actionNonce]);

  return { blink };
}
