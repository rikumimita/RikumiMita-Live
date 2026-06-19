"use client";

import type { Platform } from "@/lib/types";

/**
 * Platform icons — simple SVG marks for the platforms the built-in chat
 * supports. Used by the chat panel to label each message with its source.
 */

const STYLE = { width: 14, height: 14, display: "inline-block", verticalAlign: "middle" };

export function PlatformIcon({ platform, className = "" }: { platform: Platform; className?: string }) {
  const size = { width: 14, height: 14 };
  switch (platform) {
    case "twitch":
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#9146FF" }}>
          <path d="M2.149 0l-1.612 4.119v16.836h5.731v3.045h3.224l3.045-3.045h4.657l6.269-6.269V0H2.149zm19.164 13.612l-3.582 3.582h-5.731l-3.045 3.045v-3.045H4.119V1.791h17.194v11.821zM17.731 5.313h-1.791v5.731h1.791V5.313zm-4.836 0h-1.791v5.731h1.791V5.313z"/>
        </svg>
      );
    case "youtube":
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#FF0000" }}>
          <path d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814zM9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
        </svg>
      );
    case "kick":
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#53FC18" }}>
          <path d="M2.553 0L.682 3.07v17.86L3.07 24h4.836l1.872-3.07v-3.07h3.07V24h9.673l1.871-3.07V13.93l-3.07-3.071h-3.071v-3.07h3.071l3.07-3.071V3.07L21.728 0H2.553zm12.41 3.07h3.072v6.144h-3.072V3.071zm-9.672 0h3.071v17.858H5.29V3.071zm6.143 9.672h3.071v5.115h-3.071v-5.115z"/>
        </svg>
      );
    case "tiktok":
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#FF0050" }}>
          <path d="M12.525.02c1.31-.02 2.61-.01 3.91-.02.08 1.53.63 3.09 1.75 4.17 1.12 1.11 2.7 1.62 4.24 1.79v4.03c-1.44-.05-2.89-.35-4.2-.97-.57-.26-1.1-.59-1.62-.93-.01 2.92.01 5.84-.02 8.75-.08 1.4-.54 2.79-1.35 3.94-1.31 1.92-3.58 3.17-5.91 3.21-1.43.08-2.86-.31-4.08-1.03-2.02-1.19-3.44-3.37-3.65-5.71-.02-.5-.03-1-.01-1.49.18-1.9 1.12-3.72 2.58-4.96 1.66-1.44 3.98-2.13 6.15-1.72.02 1.48-.04 2.96-.04 4.44-.99-.32-2.15-.23-3.02.37-.63.41-1.11 1.04-1.36 1.75-.21.51-.15 1.07-.14 1.61.24 1.64 1.82 3.02 3.5 2.87 1.12-.01 2.19-.66 2.77-1.61.19-.33.4-.67.41-1.06.1-1.79.06-3.57.07-5.36.01-4.03-.01-8.05.02-12.07z"/>
        </svg>
      );
    case "discord":
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#5865F2" }}>
          <path d="M20.317 4.37a19.791 19.791 0 0 0-4.885-1.515.074.074 0 0 0-.079.037c-.21.375-.444.864-.608 1.25a18.27 18.27 0 0 0-5.487 0 12.64 12.64 0 0 0-.617-1.25.077.077 0 0 0-.079-.037A19.736 19.736 0 0 0 3.677 4.37a.07.07 0 0 0-.032.027C.533 9.046-.32 13.58.099 18.057a.082.082 0 0 0 .031.057 19.9 19.9 0 0 0 5.993 3.03.078.078 0 0 0 .084-.028 14.09 14.09 0 0 0 1.226-1.994.076.076 0 0 0-.041-.106 13.107 13.107 0 0 1-1.872-.892.077.077 0 0 1-.008-.128 10.2 10.2 0 0 0 .372-.292.074.074 0 0 1 .077-.01c3.928 1.793 8.18 1.793 12.062 0a.074.074 0 0 1 .078.01c.12.098.246.198.373.292a.077.077 0 0 1-.006.127 12.299 12.299 0 0 1-1.873.892.077.077 0 0 0-.041.107c.36.698.772 1.362 1.225 1.993a.076.076 0 0 0 .084.028 19.839 19.839 0 0 0 6.002-3.03.077.077 0 0 0 .032-.054c.5-5.177-.838-9.674-3.549-13.66a.061.061 0 0 0-.031-.03zM8.02 15.33c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.956-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.956 2.418-2.157 2.418zm7.975 0c-1.183 0-2.157-1.085-2.157-2.419 0-1.333.955-2.419 2.157-2.419 1.21 0 2.176 1.096 2.157 2.42 0 1.333-.946 2.418-2.157 2.418z"/>
        </svg>
      );
    case "custom":
    default:
      return (
        <svg {...size} className={className} viewBox="0 0 24 24" fill="currentColor" style={{ color: "#a06bff" }}>
          <path d="M12 0C5.373 0 0 5.373 0 12s5.373 12 12 12 12-5.373 12-12S18.627 0 12 0zm0 22C6.477 22 2 17.523 2 12S6.477 2 12 2s10 4.477 10 10-4.477 10-10 10zm-3-11l-2 5h2l1-2h4l1 2h2l-2-5h-2l-1 2h-2l-1-2H9z"/>
        </svg>
      );
  }
}

/** Generate a deterministic pastel avatar color from a username. */
export function avatarColor(username: string): string {
  let h = 0;
  for (let i = 0; i < username.length; i++) h = (h * 31 + username.charCodeAt(i)) | 0;
  const hue = Math.abs(h) % 360;
  return `hsl(${hue}, 60%, 65%)`;
}

/** First letter (uppercased) for the avatar circle. */
export function avatarInitial(username: string): string {
  return (username || "?").trim().charAt(0).toUpperCase();
}
