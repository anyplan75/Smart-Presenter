// 스마트 스코어가 보내는 곡 진행 소식을 받아, 연동이 켜진 찬양에서만 슬라이드를 따라가게 합니다.
// 스코어는 스마트 큐 허브 규격(ws://주소/ws)으로 SONG_MAP과 SONG_STATE를 보냅니다.
import http from 'node:http';
import { WebSocketServer, type WebSocket } from 'ws';
import type { CueItem, Slide } from '../protocol.js';
import type { Presenter } from '../presenter.js';

const PORT = Number(process.env.SCORE_LINK_PORT || 42920);

type SongSection = { timeSec: number; label: string };
type SongMap = { songId: string; title: string; sections: SongSection[] };
type SongState = {
  songId: string;
  playing: boolean;
  positionSec: number;
  bar: number;
  beat: number | null;
};

export type ScoreStatus = {
  enabled: boolean;
  port: number;
  connected: boolean;
  title: string;
  playing: boolean;
  bar: number | null;
  beat: number | null;
  section: string;
  note: string;
};

export class ScoreLink {
  private enabled = false;
  private connected = false;
  private clientId = '';
  private map: SongMap | null = null;
  private state: SongState | null = null;
  private note = '스코어 연동이 꺼져 있습니다.';
  private server: http.Server | null = null;
  private wss: WebSocketServer | null = null;
  onFollow: (() => void) | null = null;

  constructor(private presenter: Presenter) {}

  start(): void {
    if (this.server) return;
    this.server = http.createServer();
    this.wss = new WebSocketServer({ server: this.server, path: '/ws' });
    this.wss.on('connection', (socket) => this.accept(socket));
    // 포트가 이미 쓰여도 송출 서버 전체가 꺼지지 않게 합니다. 연동은 기본 꺼짐입니다.
    const fail = (error: NodeJS.ErrnoException) => {
      this.note = error.code === 'EADDRINUSE'
        ? `스코어 연동 포트 ${PORT}이 이미 사용 중입니다.`
        : '스코어 연동 소식을 열지 못했습니다.';
      console.error(this.note);
    };
    this.server.on('error', fail);
    this.wss.on('error', fail);
    this.server.listen(PORT, '127.0.0.1', () => {
      console.log(`스코어 연동 소식이 ${PORT} 포트에서 기다립니다.`);
    });
  }

  status(): ScoreStatus {
    const section = this.currentSection();
    return {
      enabled: this.enabled,
      port: PORT,
      connected: this.connected,
      title: this.map?.title || '',
      playing: Boolean(this.state?.playing),
      bar: this.state?.bar ?? null,
      beat: this.state?.beat ?? null,
      section: section?.label || '',
      note: this.note,
    };
  }

  setEnabled(enabled: boolean): ScoreStatus {
    this.enabled = enabled;
    if (!enabled) {
      this.note = '스코어 연동이 꺼져 있습니다. 키보드로 넘깁니다.';
      return this.status();
    }
    this.note = this.connected ? '스코어 진행을 기다립니다.' : '스코어 연결을 기다립니다.';
    this.follow();
    return this.status();
  }

  private accept(socket: WebSocket): void {
    this.connected = true;
    if (this.enabled) this.note = '스코어가 연결되었습니다.';
    socket.on('message', (raw) => {
      let message: Record<string, unknown>;
      try {
        message = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }
      this.handle(socket, message);
    });
    socket.on('close', () => {
      this.connected = false;
      this.state = null;
      if (this.enabled) this.note = '스코어 연결이 끊어졌습니다.';
    });
  }

  private handle(socket: WebSocket, message: Record<string, unknown>): void {
    const kind = String(message.type || '');
    if (kind === 'REGISTER') {
      this.clientId = String(message.clientId || '');
      return;
    }
    if (kind === 'TIME_SYNC_REQ') {
      const clientTimeMs = Number(message.clientTimeMs);
      const hubTimeMs = Date.now();
      this.send(socket, {
        type: 'TIME_SYNC_RES',
        clientId: this.clientId,
        hubTimeMs,
        clientTimeMs,
        clockOffsetMs: hubTimeMs - clientTimeMs,
      });
      return;
    }
    if (kind === 'HEARTBEAT') {
      // 스코어는 4초 동안 답이 없으면 연결이 끊긴 것으로 봅니다.
      this.send(socket, { type: 'HEARTBEAT', clientId: this.clientId });
      return;
    }
    if (kind === 'SONG_MAP') {
      const sections = Array.isArray(message.sections) ? message.sections : [];
      this.map = {
        songId: String(message.songId || ''),
        title: String(message.title || ''),
        sections: sections
          .map((row) => {
            const item = row as { timeSec?: unknown; label?: unknown };
            return { timeSec: Number(item.timeSec || 0), label: String(item.label || '') };
          })
          .filter((row) => row.label),
      };
      return;
    }
    if (kind === 'SONG_STATE') {
      this.state = {
        songId: String(message.songId || ''),
        playing: Boolean(message.playing),
        positionSec: Number(message.positionSec || 0),
        bar: Number(message.bar || 0),
        beat: message.beat == null ? null : Number(message.beat),
      };
      // 스코어는 같은 곡 소식이 되돌아와야 전달되는 것으로 봅니다.
      this.send(socket, { ...message, clientId: this.clientId });
      this.follow();
    }
  }

  private follow(): void {
    if (!this.enabled || !this.state || !this.map) return;
    if (this.presenter.externalSyncLocked) {
      this.note = '외부 신호 차단 중이라 스코어를 따라가지 않습니다.';
      return;
    }
    if (!this.state.playing) {
      this.note = '스코어가 멈춰 있어 슬라이드를 바꾸지 않습니다.';
      return;
    }
    const item = this.presenter.sheet.items.find((row) => row.id === this.presenter.liveCueId);
    if (!item || item.kind !== 'song') {
      this.note = '찬양 화면이 아니어서 스코어를 따라가지 않습니다.';
      return;
    }
    if (item.title.trim() !== this.map.title.trim()) {
      this.note = `지금 찬양 제목과 스코어 곡 이름(${this.map.title})이 다릅니다.`;
      return;
    }
    const index = slideFor(item, this.map, this.state);
    if (index == null) {
      this.note = '스코어 구간과 같은 이름의 찬양 슬라이드가 없습니다.';
      return;
    }
    if (index === this.presenter.liveSlideIndex) {
      this.note = `스코어 ${this.state.bar}마디를 따라가는 중입니다.`;
      return;
    }
    this.presenter.goto(item.id, index);
    this.note = `스코어 ${this.state.bar}마디에 맞춰 슬라이드를 바꿨습니다.`;
    this.onFollow?.();
  }

  private currentSection(): SongSection | null {
    if (!this.map || !this.state) return null;
    let found: SongSection | null = null;
    for (const section of this.map.sections) {
      if (section.timeSec <= this.state.positionSec) found = section;
    }
    return found;
  }

  private send(socket: WebSocket, payload: unknown): void {
    if (socket.readyState !== socket.OPEN) return;
    socket.send(JSON.stringify(payload));
  }
}

function slideFor(item: CueItem, map: SongMap, state: SongState): number | null {
  const sections = map.sections;
  if (sections.length === 0) return null;
  let sectionIndex = 0;
  for (let i = 0; i < sections.length; i += 1) {
    if (sections[i].timeSec <= state.positionSec) sectionIndex = i;
  }
  const label = normalizeSection(sections[sectionIndex].label);
  let occurrence = 0;
  for (let i = 0; i < sectionIndex; i += 1) {
    if (normalizeSection(sections[i].label) === label) occurrence += 1;
  }
  const groups = groupSlides(item.slides);
  const matched = groups.filter((group) => group.label === label);
  const group = matched[occurrence];
  if (!group) return null;
  if (group.indexes.length === 1) return group.indexes[0];

  // 같은 구간 안에 슬라이드가 여러 장이면, 그 구간의 마디 범위로 나눕니다.
  const start = sections[sectionIndex].timeSec;
  const end = sections[sectionIndex + 1]?.timeSec ?? start + 1;
  const span = Math.max(0.001, end - start);
  const ratio = Math.min(0.999, Math.max(0, (state.positionSec - start) / span));
  const offset = Math.min(group.indexes.length - 1, Math.floor(ratio * group.indexes.length));
  return group.indexes[offset];
}

function groupSlides(slides: Slide[]): { label: string; indexes: number[] }[] {
  const groups: { label: string; indexes: number[] }[] = [];
  slides.forEach((slide, index) => {
    const label = normalizeSection(slide.section);
    const last = groups[groups.length - 1];
    if (last && last.label === label) last.indexes.push(index);
    else groups.push({ label, indexes: [index] });
  });
  return groups;
}

function normalizeSection(label: string): string {
  const text = label.trim().toLowerCase();
  if (!text) return '';
  if (text.includes('intro') || text.includes('전주') || text.includes('인트로')) return 'intro';
  if (text.includes('chorus') || text.includes('후렴')) return 'chorus';
  if (text.includes('verse') || text.includes('절')) return 'verse';
  if (text.includes('bridge') || text.includes('브릿지') || text.includes('브리지')) return 'bridge';
  if (text.includes('interlude') || text.includes('간주')) return 'interlude';
  if (text.includes('outro') || text.includes('아웃트로') || text.includes('끝')) return 'outro';
  return text;
}
