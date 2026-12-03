import type { OrbState } from '../types/friday';

export type WsConnectionStatus =
  | 'disconnected'
  | 'connecting'
  | 'connected'
  | 'error';

export type FridayWsEvent =
  | { type: 'orb.state'; state: OrbState }
  | { type: 'audio.waveform'; levels: number[] }
  | { type: 'transcript.delta'; role: 'user' | 'assistant'; text: string; final: boolean }
  | { type: 'error'; message: string };

type EventHandler = (event: FridayWsEvent) => void;
type StatusHandler = (status: WsConnectionStatus) => void;

/**
 * Typed WebSocket client prepared for FastAPI `/ws/voice` bidirectional audio/text streaming.
 * Remains disconnected when running in frontend-only Mock Preview mode.
 */
export class FridayWebSocketClient {
  private socket: WebSocket | null = null;
  private status: WsConnectionStatus = 'disconnected';
  private eventListeners = new Set<EventHandler>();
  private statusListeners = new Set<StatusHandler>();

  getStatus(): WsConnectionStatus {
    return this.status;
  }

  onEvent(handler: EventHandler): () => void {
    this.eventListeners.add(handler);
    return () => this.eventListeners.delete(handler);
  }

  onStatusChange(handler: StatusHandler): () => void {
    this.statusListeners.add(handler);
    return () => this.statusListeners.delete(handler);
  }

  connect(wsUrl: string): void {
    this.disconnect();
    this.setStatus('connecting');

    try {
      const ws = new WebSocket(wsUrl);
      this.socket = ws;

      ws.onopen = () => {
        this.setStatus('connected');
      };

      ws.onmessage = (msg) => {
        try {
          const parsed = JSON.parse(String(msg.data)) as FridayWsEvent;
          this.eventListeners.forEach((fn) => fn(parsed));
        } catch {
          this.eventListeners.forEach((fn) =>
            fn({ type: 'error', message: 'Malformed WebSocket payload from backend.' }),
          );
        }
      };

      ws.onerror = () => {
        this.setStatus('error');
        this.eventListeners.forEach((fn) =>
          fn({
            type: 'error',
            message: `WebSocket connection failed for ${wsUrl}.`,
          }),
        );
      };

      ws.onclose = () => {
        this.socket = null;
        if (this.status !== 'error') {
          this.setStatus('disconnected');
        }
      };
    } catch {
      this.setStatus('error');
    }
  }

  sendTextCommand(text: string): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify({ type: 'command.text', text }));
    return true;
  }

  sendAudioChunk(pcmBase64: string): boolean {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN) {
      return false;
    }
    this.socket.send(JSON.stringify({ type: 'audio.chunk', data: pcmBase64 }));
    return true;
  }

  disconnect(): void {
    if (this.socket) {
      this.socket.close();
      this.socket = null;
    }
    this.setStatus('disconnected');
  }

  private setStatus(next: WsConnectionStatus): void {
    this.status = next;
    this.statusListeners.forEach((fn) => fn(next));
  }
}

export const fridayWsClient = new FridayWebSocketClient();
