"use client";

import { motion } from "framer-motion";
import type { ChatMessage } from "@/lib/types";
import { EMOTION_EMOJI } from "@/components/avatar/expressions";
import Markdown from "./Markdown";
import RikumiThumb from "./RikumiThumb";
import Typewriter from "./Typewriter";
import { PlatformIcon, avatarColor, avatarInitial } from "./PlatformIcon";

/**
 * Renders a single chat message bubble.
 *
 *  - User messages (from the built-in chat input or REST API): show on the right
 *    with the sender's avatar (deterministic pastel circle) + platform icon +
 *    username + timestamp.
 *  - Rikumi's messages: show on the left with her avatar + emotion tag.
 *
 * The `platform` field is set when the message came in via the REST API or
 * websocket chat_incoming message (e.g. Twitch, YouTube, Kick, TikTok, Discord).
 */
export default function MessageBubble({ msg }: { msg: ChatMessage }) {
  const isUser = msg.role === "user";
  const fresh = Date.now() - msg.timestamp < 4000;
  const time = new Date(msg.timestamp).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" });

  if (isUser) {
    const platform = msg.platform ?? "custom";
    return (
      <motion.div
        initial={{ opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-end gap-2 justify-end"
      >
        <div className="flex flex-col items-end gap-0.5 max-w-[80%]">
          <div className="flex items-center gap-1.5 text-[0.65rem] text-white/55">
            <PlatformIcon platform={platform} />
            <span className="font-medium text-white/75">@{msg.username || "You"}</span>
            <span className="text-white/35">{time}</span>
          </div>
          <div className="rounded-2xl rounded-br-sm bg-ui-pink/85 px-3 py-2 text-sm text-[#2a1020] shadow">
            <Markdown>{msg.text}</Markdown>
          </div>
        </div>
        <div
          className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-xs font-bold text-white/90 shadow ring-1 ring-white/10"
          style={{ background: avatarColor(msg.username || "you") }}
        >
          {avatarInitial(msg.username || "Y")}
        </div>
      </motion.div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} className="flex items-end gap-2">
      <RikumiThumb />
      <div className="max-w-[82%] rounded-2xl rounded-bl-sm bg-ui-teal/15 px-3 py-2 text-white ring-1 ring-ui-teal/25">
        {msg.emotion && (
          <div className="mb-0.5 flex items-center gap-1 text-[0.7rem] uppercase tracking-wide text-ui-teal/80">
            <span>{EMOTION_EMOJI[msg.emotion]}</span>
            <span>{msg.emotion}</span>
            {msg.username && msg.username !== "You" && <span className="text-white/40">· @{msg.username}</span>}
          </div>
        )}
        <Typewriter text={msg.text} animate={fresh} />
      </div>
    </motion.div>
  );
}
