"use client";

import { useEffect, useRef, useState } from "react";
import { motion, useDragControls } from "framer-motion";
import { runtime } from "@/lib/runtime/runtime";
import { useStore } from "@/lib/store/useStore";
import MessageBubble from "./MessageBubble";
import RikumiThumb from "./RikumiThumb";
import TypingDots from "./TypingDots";

export default function ChatPanel() {
  const messages = useStore((s) => s.messages);
  const typing = useStore((s) => s.rikumiTyping);
  const connected = useStore((s) => s.connected);
  const clearMessages = useStore((s) => s.clearMessages);
  const [draft, setDraft] = useState("");
  const [min, setMin] = useState(false);
  const dragControls = useDragControls();
  const endRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: "smooth" });
  }, [messages, typing]);

  const send = () => {
    const text = draft.trim();
    if (!text) return;
    runtime.sendChat(text);
    setDraft("");
  };

  return (
    <motion.div
      drag
      dragListener={false}
      dragControls={dragControls}
      dragMomentum={false}
      dragElastic={0}
      className={`glass pointer-events-auto flex w-[340px] flex-col overflow-hidden rounded-2xl shadow-2xl ${
        min ? "" : "h-[58vh] max-h-[560px]"
      }`}
    >
      {/* header (drag handle) */}
      <div
        onPointerDown={(e) => dragControls.start(e)}
        className="flex cursor-grab select-none items-center justify-between border-b border-white/10 px-3 py-2 active:cursor-grabbing"
      >
        <div className="flex items-center gap-2">
          <RikumiThumb size={26} />
          <div>
            <div className="text-sm font-semibold text-white">Rikumi Mita</div>
            <div className="text-[0.65rem] text-ui-teal/80">
              {connected ? "● live" : "● connecting…"}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-0.5">
          <button
            onClick={clearMessages}
            className="rounded-md px-2 py-1 text-xs text-white/50 hover:bg-white/10 hover:text-white"
            title="Clear chat"
          >
            clear
          </button>
          <button
            onClick={() => setMin((m) => !m)}
            className="rounded px-2 py-0.5 text-white/50 hover:bg-white/10 hover:text-white"
            title={min ? "Restore" : "Minimize"}
          >
            {min ? "▢" : "—"}
          </button>
        </div>
      </div>

      {!min && (
      <>
      {/* messages */}
      <div className="thin-scroll flex-1 space-y-3 overflow-y-auto px-3 py-3">
        {messages.length === 0 && (
          <div className="mt-6 text-center text-sm text-white/45">
            Say hi to Rikumi~ 💖
            <div className="mt-1 text-xs text-white/30">She speaks out loud — make sure your volume is on.</div>
          </div>
        )}
        {messages.map((m) => (
          <MessageBubble key={m.id} msg={m} />
        ))}
        {typing && (
          <div className="flex items-end gap-2">
            <RikumiThumb />
            <div className="rounded-2xl rounded-bl-sm bg-ui-teal/15 px-2 ring-1 ring-ui-teal/25">
              <TypingDots />
            </div>
          </div>
        )}
        <div ref={endRef} />
      </div>

      {/* input */}
      <div className="flex items-end gap-2 border-t border-white/10 p-2">
        <textarea
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !e.shiftKey) {
              e.preventDefault();
              send();
            }
          }}
          rows={1}
          placeholder="Talk to Rikumi…"
          className="thin-scroll max-h-24 flex-1 resize-none rounded-xl bg-black/30 px-3 py-2 text-sm text-white outline-none ring-1 ring-white/10 placeholder:text-white/30 focus:ring-ui-pink"
        />
        <button
          onClick={send}
          className="rounded-xl bg-ui-pink px-3 py-2 text-sm font-semibold text-[#2a1020] transition hover:brightness-110"
        >
          Send
        </button>
      </div>
      </>
      )}
    </motion.div>
  );
}
