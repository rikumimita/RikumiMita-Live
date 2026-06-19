"use client";

import { useState } from "react";
import { motion, useDragControls } from "framer-motion";

/**
 * Reusable frosted floating window: drag by the title bar, minimize to just the bar,
 * or close. Used by Settings / Stream-Deck / Event-Simulator panels.
 */
export default function PanelShell({
  title,
  onClose,
  className = "",
  children,
}: {
  title: string;
  onClose: () => void;
  className?: string;
  children: React.ReactNode;
}) {
  const controls = useDragControls();
  const [min, setMin] = useState(false);

  return (
    <motion.div
      drag
      dragListener={false}
      dragControls={controls}
      dragMomentum={false}
      dragElastic={0}
      className={`glass pointer-events-auto flex max-h-[82vh] flex-col overflow-hidden rounded-2xl shadow-2xl ${className}`}
    >
      <div
        onPointerDown={(e) => controls.start(e)}
        className="flex cursor-grab select-none items-center justify-between border-b border-white/10 px-3 py-2 active:cursor-grabbing"
      >
        <h2 className="text-sm font-semibold text-white">{title}</h2>
        <div className="flex items-center gap-0.5">
          <button
            onClick={() => setMin((m) => !m)}
            className="rounded px-2 py-0.5 text-white/50 hover:bg-white/10 hover:text-white"
            title={min ? "Restore" : "Minimize"}
          >
            {min ? "▢" : "—"}
          </button>
          <button
            onClick={onClose}
            className="rounded px-2 py-0.5 text-white/50 hover:bg-white/10 hover:text-white"
            aria-label="Close"
          >
            ✕
          </button>
        </div>
      </div>
      {!min && <div className="thin-scroll overflow-y-auto p-3">{children}</div>}
    </motion.div>
  );
}
