import type { BackendToClient, ClientToBackend } from "@/lib/types";

export type BackendListener = (msg: BackendToClient) => void;

/**
 * The single contract the UI talks to. Two implementations exist:
 *  - MockBackend       — in-process, persona-driven (Pass 1 default, zero setup)
 *  - WebSocketBackend  — the real Python backend on ws://host:port
 *
 * Both speak the exact Feature 6 message schema (lib/types.ts), so swapping one for
 * the other is invisible to every component.
 */
export interface BackendClient {
  readonly mode: "mock" | "websocket";
  connect(): Promise<void>;
  disconnect(): void;
  send(msg: ClientToBackend): void;
  /** Subscribe to backend→client messages. Returns an unsubscribe fn. */
  on(listener: BackendListener): () => void;
  isConnected(): boolean;
}

/** Tiny synchronous emitter shared by both implementations. */
export class Emitter {
  private listeners = new Set<BackendListener>();
  on(l: BackendListener): () => void {
    this.listeners.add(l);
    return () => this.listeners.delete(l);
  }
  emit(msg: BackendToClient) {
    for (const l of this.listeners) l(msg);
  }
  clear() {
    this.listeners.clear();
  }
}
