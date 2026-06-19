import { WebSocketBackend } from "./WebSocketBackend";
import type { BackendClient } from "./types";

export type { BackendClient, BackendListener } from "./types";
export { WebSocketBackend } from "./WebSocketBackend";

export interface CreateBackendOptions {
  /** Override the WS URL; defaults to NEXT_PUBLIC_WS_URL or ws://localhost:8765. */
  wsUrl?: string;
}

export function resolveWsUrl(override?: string): string {
  if (override) return override;
  if (typeof process !== "undefined" && process.env.NEXT_PUBLIC_WS_URL) {
    return process.env.NEXT_PUBLIC_WS_URL;
  }
  return "ws://localhost:8765";
}

/**
 * Returns a WebSocket backend client. The client auto-reconnects on disconnect
 * (with exponential backoff) so the app gracefully handles the backend being
 * briefly unavailable. There is no separate "mock" mode — if the backend is
 * down, the UI shows "● connecting…" until it comes back.
 */
export async function createBackend(opts: CreateBackendOptions = {}): Promise<BackendClient> {
  const url = resolveWsUrl(opts.wsUrl);
  const ws = new WebSocketBackend(url);
  try {
    await ws.connect();
  } catch (e) {
    // Don't throw — the WebSocketBackend schedules its own reconnect. Return
    // the instance so the caller can subscribe to messages that will start
    // flowing once the connection succeeds.
    console.warn(`[backend] initial WS connect failed (${(e as Error).message}); will retry in background`);
  }
  return ws;
}
