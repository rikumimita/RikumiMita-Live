import type { BackendToClient, ClientToBackend } from "@/lib/types";
import { Emitter, type BackendClient, type BackendListener } from "./types";

/**
 * Talks to the real Python backend over the WebSocket protocol.
 *
 * Auto-reconnects on disconnect with exponential backoff (1s → 2s → 4s → 8s,
 * capped at 15s) so the app gracefully handles the backend being briefly
 * unavailable (e.g. during a Docker restart). While disconnected, sent
 * messages are queued and flushed on reconnect.
 *
 * The "offline" state is shown in the UI as "● connecting…" — there is no
 * separate "mock" mode anymore.
 */
export class WebSocketBackend implements BackendClient {
  readonly mode = "websocket" as const;
  private ws: WebSocket | null = null;
  private emitter = new Emitter();
  private url: string;
  private connectTimeoutMs: number;
  private reconnectTask: ReturnType<typeof setTimeout> | null = null;
  private reconnectDelayMs = 1000;
  private pending: ClientToBackend[] = [];
  private intentionallyClosed = false;

  constructor(url: string, connectTimeoutMs = 2500) {
    this.url = url;
    this.connectTimeoutMs = connectTimeoutMs;
  }

  connect(): Promise<void> {
    return new Promise((resolve, reject) => {
      let settled = false;
      let ws: WebSocket;
      try {
        ws = new WebSocket(this.url);
      } catch (err) {
        reject(err);
        return;
      }
      this.ws = ws;

      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          try { ws.close(); } catch { /* ignore */ }
          reject(new Error(`WebSocket connect timed out: ${this.url}`));
        }
      }, this.connectTimeoutMs);

      ws.onopen = () => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        this.reconnectDelayMs = 1000; // reset backoff
        // Flush pending
        if (this.pending.length) {
          for (const m of this.pending) this._send(m);
          this.pending = [];
        }
        resolve();
      };
      ws.onerror = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`WebSocket error: ${this.url}`));
        }
      };
      ws.onclose = () => {
        if (!settled) {
          settled = true;
          clearTimeout(timer);
          reject(new Error(`WebSocket closed before open: ${this.url}`));
        }
        // Schedule a reconnect (unless we closed intentionally)
        if (!this.intentionallyClosed) {
          this._scheduleReconnect();
        }
      };
      ws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data) as BackendToClient;
          this.emitter.emit(msg);
        } catch {
          /* ignore malformed frames */
        }
      };
    });
  }

  private _scheduleReconnect() {
    if (this.reconnectTask) return;
    this.reconnectTask = setTimeout(async () => {
      this.reconnectTask = null;
      if (this.intentionallyClosed) return;
      console.log(`[WS] reconnecting to ${this.url} (delay=${this.reconnectDelayMs}ms)…`);
      try {
        await this.connect();
        console.log("[WS] reconnected");
      } catch {
        // exponential backoff, capped at 15s
        this.reconnectDelayMs = Math.min(15000, this.reconnectDelayMs * 2);
        this._scheduleReconnect();
      }
    }, this.reconnectDelayMs);
  }

  disconnect(): void {
    this.intentionallyClosed = true;
    if (this.reconnectTask) {
      clearTimeout(this.reconnectTask);
      this.reconnectTask = null;
    }
    if (this.ws) {
      this.ws.onopen = this.ws.onclose = this.ws.onerror = this.ws.onmessage = null;
      try { this.ws.close(); } catch { /* ignore */ }
      this.ws = null;
    }
    this.emitter.clear();
  }

  isConnected(): boolean {
    return this.ws?.readyState === WebSocket.OPEN;
  }

  on(listener: BackendListener): () => void {
    return this.emitter.on(listener);
  }

  send(msg: ClientToBackend): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this._send(msg);
    } else {
      // Queue until reconnect
      this.pending.push(msg);
    }
  }

  private _send(msg: ClientToBackend): void {
    if (this.ws?.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(msg));
      } catch {
        this.pending.push(msg);
      }
    }
  }
}
