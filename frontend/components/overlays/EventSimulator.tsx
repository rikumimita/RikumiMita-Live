"use client";

import { useState } from "react";
import { runtime } from "@/lib/runtime/runtime";
import { PLATFORMS, STREAMING_EVENT_TYPES, type Platform, type StreamingEventType } from "@/lib/types";
import PanelShell from "./PanelShell";

interface Field {
  key: string;
  label: string;
  type: "text" | "number";
  def: string;
}

const FIELDS: Record<StreamingEventType, Field[]> = {
  new_subscriber: [
    { key: "tier", label: "Tier", type: "number", def: "1" },
    { key: "cumulative_months", label: "Cumulative months", type: "number", def: "1" },
    { key: "streak_months", label: "Streak months", type: "number", def: "1" },
    { key: "sub_message", label: "Sub message", type: "text", def: "Love your music!" },
  ],
  resubscriber: [
    { key: "tier", label: "Tier", type: "number", def: "2" },
    { key: "cumulative_months", label: "Cumulative months", type: "number", def: "12" },
    { key: "streak_months", label: "Streak months", type: "number", def: "12" },
    { key: "sub_message", label: "Sub message", type: "text", def: "A year already!" },
  ],
  gift_sub: [
    { key: "recipient", label: "Recipient", type: "text", def: "newbie_jay" },
    { key: "tier", label: "Tier", type: "number", def: "1" },
  ],
  mass_gift_sub: [
    { key: "gift_count", label: "Gift count", type: "number", def: "20" },
    { key: "tier", label: "Tier", type: "number", def: "1" },
  ],
  new_follower: [],
  raid: [
    { key: "viewer_count", label: "Viewers", type: "number", def: "250" },
    { key: "raider_channel", label: "Raider channel", type: "text", def: "synthwave_sam" },
  ],
  donation: [
    { key: "amount", label: "Amount", type: "text", def: "25" },
    { key: "currency", label: "Currency", type: "text", def: "USD" },
    { key: "message", label: "Message", type: "text", def: "For the cat treats 🐱" },
  ],
  hype_train_start: [{ key: "level", label: "Level", type: "number", def: "1" }],
  hype_train_level_up: [
    { key: "new_level", label: "New level", type: "number", def: "3" },
    { key: "total_contributions", label: "Total contributions", type: "number", def: "42" },
  ],
  channel_point_redemption: [
    { key: "reward_name", label: "Reward name", type: "text", def: "Goth mode!" },
    { key: "cost", label: "Cost", type: "number", def: "500" },
    { key: "message", label: "Message", type: "text", def: "do it do it" },
  ],
  first_chatter: [{ key: "message_text", label: "Message", type: "text", def: "hi everyone, first time here" }],
  user_return: [
    { key: "last_seen_date", label: "Last seen", type: "text", def: "2026-04-01" },
    { key: "absence_duration_days", label: "Days away", type: "number", def: "60" },
  ],
};

export default function EventSimulator({ onClose }: { onClose: () => void }) {
  const [platform, setPlatform] = useState<Platform>("twitch");
  const [eventType, setEventType] = useState<StreamingEventType>("new_subscriber");
  const [username, setUsername] = useState("coolcat42");
  const [vals, setVals] = useState<Record<string, string>>({});

  const fields = FIELDS[eventType];
  const getVal = (f: Field) => vals[`${eventType}.${f.key}`] ?? f.def;

  const fire = (overrideType?: StreamingEventType, data?: Record<string, unknown>, user?: string) => {
    const type = overrideType ?? eventType;
    const built =
      data ??
      Object.fromEntries(
        FIELDS[type].map((f) => {
          const raw = vals[`${type}.${f.key}`] ?? f.def;
          return [f.key, f.type === "number" ? Number(raw) : raw];
        })
      );
    runtime.fireEvent({ event_type: type, platform, username: user ?? username, data: built });
  };

  return (
    <PanelShell title="🎬 Streaming Event Simulator" onClose={onClose} className="w-[340px]">
      {/* quick presets */}
      <div className="mb-3 flex flex-wrap gap-2">
        <Preset label="🎉 New Sub" onClick={() => fire("new_subscriber", { tier: 1, streak_months: 1, sub_message: "first sub!" }, "coolcat42")} />
        <Preset label="💣 Gift Bomb ×20" onClick={() => fire("mass_gift_sub", { gift_count: 20, tier: 1 }, "bigheart_max")} />
        <Preset label="🚀 Raid 250" onClick={() => fire("raid", { viewer_count: 250, raider_channel: "synthwave_sam" }, "synthwave_sam")} />
        <Preset label="💸 Donation" onClick={() => fire("donation", { amount: "25", currency: "USD", message: "love you Rikumi" }, "kind_anon")} />
      </div>

      <div className="space-y-2 text-sm">
        <Row label="Platform">
          <Select value={platform} onChange={(v) => setPlatform(v as Platform)} options={[...PLATFORMS]} />
        </Row>
        <Row label="Event">
          <Select value={eventType} onChange={(v) => setEventType(v as StreamingEventType)} options={[...STREAMING_EVENT_TYPES]} />
        </Row>
        <Row label="Username">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            className="input"
          />
        </Row>
        {fields.map((f) => (
          <Row key={f.key} label={f.label}>
            <input
              type={f.type}
              value={getVal(f)}
              onChange={(e) => setVals((v) => ({ ...v, [`${eventType}.${f.key}`]: e.target.value }))}
              className="input"
            />
          </Row>
        ))}
      </div>

      <button
        onClick={() => fire()}
        className="mt-4 w-full rounded-xl bg-ui-pink px-3 py-2 text-sm font-semibold text-[#2a1020] transition hover:brightness-110"
      >
        Fire event →
      </button>

      <style jsx>{`
        :global(.input) {
          width: 100%;
          border-radius: 0.5rem;
          background: rgba(0, 0, 0, 0.3);
          padding: 0.35rem 0.5rem;
          color: white;
          outline: none;
          box-shadow: inset 0 0 0 1px rgba(255, 255, 255, 0.1);
        }
        :global(.input:focus) {
          box-shadow: inset 0 0 0 1px #ff7eb6;
        }
      `}</style>
    </PanelShell>
  );
}

const Row = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <label className="flex items-center justify-between gap-3">
    <span className="w-32 shrink-0 text-white/60">{label}</span>
    <span className="flex-1">{children}</span>
  </label>
);

const Preset = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button onClick={onClick} className="rounded-full bg-white/5 px-3 py-1 text-xs text-white/85 ring-1 ring-white/10 hover:bg-ui-pink/20 hover:ring-ui-pink/40">
    {label}
  </button>
);

function Select({ value, onChange, options }: { value: string; onChange: (v: string) => void; options: string[] }) {
  return (
    <select
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className="w-full rounded-lg bg-black/30 px-2 py-1.5 text-white outline-none ring-1 ring-white/10 focus:ring-ui-pink"
    >
      {options.map((o) => (
        <option key={o} value={o} className="bg-ui-ink">
          {o}
        </option>
      ))}
    </select>
  );
}
