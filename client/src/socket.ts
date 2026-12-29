import type { Envelope, PresenterState } from './types';
import { emptyState } from './types';

type Listener = (state: PresenterState, connected: boolean) => void;
type EventListener = (type: string, payload: unknown) => void;

// 출력 화면은 연결이 끊기면 최대 3초 간격으로 다시 붙습니다.
export class PresenterSocket {
  private ws: WebSocket | null = null;
  private role: string;
  private listeners = new Set<Listener>();
  private events = new Set<EventListener>();
  private state: PresenterState = emptyState();
  private connected = false;
  private closed = false;
  private attempt = 0;
  private beat: number | null = null;
  private reconnectTimer: number | null = null;

  private base: string;

  constructor(role: string, base = '') {
    this.role = role;
    this.base = base.replace(/\/$/, '');
  }

  subscribe(fn: Listener): () => void {
    this.listeners.add(fn);
    fn(this.state, this.connected);
    return () => this.listeners.delete(fn);
  }

  onEvent(fn: EventListener): () => void {
    this.events.add(fn);
    return () => this.events.delete(fn);
  }

  connect(): void {
    this.closed = false;
    this.open();
  }

  close(): void {
    this.closed = true;
    if (this.beat) window.clearInterval(this.beat);
    if (this.reconnectTimer) window.clearTimeout(this.reconnectTimer);
    this.ws?.close();
  }

  send(type: string, payload: unknown = {}): void {
    if (!this.ws || this.ws.readyState !== WebSocket.OPEN) return;
    const msg: Envelope = { type, source: this.role, timestamp: Date.now(), payload };
    this.ws.send(JSON.stringify(msg));
  }

  private emit(): void {
    for (const fn of this.listeners) fn(this.state, this.connected);
  }

  private open(): void {
    let wsUrl = '';
    if (this.base) {
      const url = new URL(this.base);
      const proto = url.protocol === 'https:' ? 'wss' : 'ws';
      wsUrl = `${proto}://${url.host}/ws`;
    } else {
      const proto = location.protocol === 'https:' ? 'wss' : 'ws';
      wsUrl = `${proto}://${location.host}/ws`;
    }
    const ws = new WebSocket(wsUrl);
    this.ws = ws;

    ws.onopen = () => {
      this.connected = true;
      this.attempt = 0;
      this.send('HELLO', { role: this.role });
      this.send('HEARTBEAT', {});
      this.emit();
      if (this.beat) window.clearInterval(this.beat);
      this.beat = window.setInterval(() => this.send('HEARTBEAT', {}), 5000);
    };

    ws.onmessage = (event) => {
      let msg: Envelope;
      try {
        msg = JSON.parse(String(event.data)) as Envelope;
      } catch {
        return;
      }
      if (msg.type === 'STATE_SYNC' && msg.payload) {
        this.state = msg.payload as PresenterState;
        this.emit();
      }
      for (const fn of this.events) fn(msg.type, msg.payload);
    };

    ws.onclose = () => {
      this.connected = false;
      this.emit();
      if (this.closed) return;
      // 지수 백오프. 간격은 3초를 넘지 않습니다.
      const wait = Math.min(3000, 400 * 2 ** this.attempt);
      this.attempt += 1;
      this.reconnectTimer = window.setTimeout(() => this.open(), wait);
    };
  }
}

export function newId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function parseLyrics(text: string): { id: string; section: string; text: string }[] {
  const chunks = text.replace(/\r\n/g, '\n').split(/\n\s*\n/);
  const slides: { id: string; section: string; text: string }[] = [];
  let section = '';
  for (const raw of chunks) {
    const body: string[] = [];
    for (const line of raw.split('\n')) {
      const tag = line.trim().match(/^\[([^\]]+)\]$/);
      if (tag) {
        section = tag[1].trim();
        continue;
      }
      if (line.trim()) body.push(line.trim());
    }
    if (body.length === 0) continue;
    slides.push({ id: newId('slide'), section, text: body.join('\n') });
  }
  return slides;
}

export function lyricsOf(item: { slides: { section: string; text: string }[] }): string {
  const parts: string[] = [];
  let last = '';
  for (const slide of item.slides) {
    if (slide.section && slide.section !== last) {
      parts.push(`[${slide.section}]`);
      last = slide.section;
    }
    parts.push(slide.text);
    parts.push('');
  }
  return parts.join('\n').trim();
}
