import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { WebSocketServer, type WebSocket } from 'ws';
import { ensureSampleBible, listBibleFiles, searchBible } from './bibles.js';
import { ensureStarterCuesheet, listCuesheets, loadCuesheet, safeCueName } from './cues.js';
import { checkLicense } from './license.js';
import { listMedia, safeMediaName } from './media.js';
import { CLIENT_DIST, MEDIA_DIR } from './paths.js';
import { Presenter } from './presenter.js';
import { wrap, type Envelope } from './protocol.js';
import { newId } from './slides.js';
import { BridgeManager } from './bridge/BridgeManager.js';
import type { BridgeMapping } from './bridge/types.js';

const PORT = Number(process.env.PORT || 8787);
const HEARTBEAT_MS = 5000;
const STALE_MS = 15000;

ensureSampleBible();
const presenter = new Presenter(ensureStarterCuesheet());
const bridge = new BridgeManager(presenter);
bridge.onSlideChange = () => emitTrigger();

type Client = {
  id: string;
  role: string;
  socket: WebSocket;
  lastBeat: number;
};

const clients = new Map<string, Client>();

function send(socket: WebSocket, type: string, payload: unknown): void {
  if (socket.readyState !== socket.OPEN) return;
  socket.send(JSON.stringify(wrap(type, 'presenter', payload)));
}

function broadcast(type: string, payload: unknown, except?: string): void {
  for (const client of clients.values()) {
    if (except && client.id === except) continue;
    send(client.socket, type, payload);
  }
}

function outputList() {
  const now = Date.now();
  return [...clients.values()]
    .filter((client) => client.role.startsWith('out-'))
    .map((client) => ({
      id: client.id,
      role: client.role,
      stale: now - client.lastBeat > STALE_MS,
    }));
}

function publishState(): void {
  presenter.setOutputs(outputList());
  broadcast('STATE_SYNC', presenter.snapshot());
}

presenter.onChange(() => {
  broadcast('STATE_SYNC', presenter.snapshot());
});

const app = express();
app.use(express.json({ limit: '2mb' }));

app.get('/api/bridge', (_req, res) => {
  res.json(bridge.status());
});

app.post('/api/bridge', (req, res) => {
  const body = req.body as BridgeMapping;
  if (!body || typeof body !== 'object' || !body.osc || !body.midi) {
    res.status(400).json({ error: '외부 연동 설정 모양이 올바르지 않습니다.' });
    return;
  }
  void bridge.update(body).then((status) => res.json(status));
});

app.post('/api/bridge/learn', (_req, res) => {
  res.json(bridge.listen());
});

app.post('/api/bridge/test', (req, res) => {
  const kind = req.body?.kind === 'midi' ? 'midi' : 'osc';
  bridge.testSend(kind, String(req.body?.address || '/presenter/test'));
  res.json(bridge.status());
});

app.get('/api/health', (_req, res) => {
  const license = checkLicense();
  res.json({ ok: license.ok, license: license.reason });
});

app.get('/api/media', (_req, res) => {
  res.json({ files: listMedia() });
});

app.get('/api/bibles', (_req, res) => {
  res.json({ files: listBibleFiles() });
});

app.get('/api/bibles/search', (req, res) => {
  const q = String(req.query.q || '');
  res.json({ hits: searchBible(q) });
});

app.get('/api/cuesheets', (_req, res) => {
  res.json({ names: listCuesheets(), current: presenter.sheet.name });
});

app.get('/api/cuesheets/:name', (req, res) => {
  const sheet = loadCuesheet(req.params.name);
  if (!sheet) {
    res.status(404).json({ error: '순서표를 찾지 못했습니다.' });
    return;
  }
  res.json(sheet);
});

app.get('/media/:name', (req, res) => {
  const name = safeMediaName(decodeURIComponent(req.params.name));
  if (!name) {
    res.status(400).end();
    return;
  }
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) {
    res.status(404).end();
    return;
  }
  res.sendFile(file);
});

const viteDev = process.env.VITE_DEV === '1';

if (viteDev) {
  // 개발 중에는 화면 요청을 Vite(5173)로 넘깁니다. 출력 주소는 8787 하나로 맞춥니다.
  app.use(async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    try {
      const upstream = await fetch(`http://127.0.0.1:5173${req.originalUrl}`);
      res.status(upstream.status);
      upstream.headers.forEach((value, key) => {
        if (key === 'content-encoding' || key === 'transfer-encoding' || key === 'content-length') return;
        res.setHeader(key, value);
      });
      res.end(Buffer.from(await upstream.arrayBuffer()));
    } catch {
      res.status(502).send('화면 서버를 기다리는 중입니다.');
    }
  });
} else if (fs.existsSync(CLIENT_DIST)) {
  app.use(express.static(CLIENT_DIST));
  app.get('*', (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    res.sendFile(path.join(CLIENT_DIST, 'index.html'));
  });
}

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

wss.on('connection', (socket) => {
  const id = newId('client');
  const client: Client = { id, role: 'unknown', socket, lastBeat: Date.now() };
  clients.set(id, client);
  send(socket, 'STATE_SYNC', presenter.snapshot());

  socket.on('message', (raw) => {
    let msg: Envelope;
    try {
      msg = JSON.parse(String(raw)) as Envelope;
    } catch {
      return;
    }
    if (!msg || typeof msg.type !== 'string') return;
    handle(client, msg);
  });

  socket.on('close', () => {
    clients.delete(id);
    publishState();
  });
});

function handle(client: Client, msg: Envelope): void {
  const payload = (msg.payload || {}) as Record<string, unknown>;

  if (msg.type === 'HELLO') {
    client.role = String(payload.role || 'unknown');
    client.lastBeat = Date.now();
    publishState();
    return;
  }

  if (msg.type === 'HEARTBEAT') {
    client.lastBeat = Date.now();
    send(client.socket, 'HEARTBEAT', { ok: true });
    return;
  }

  if (msg.type === 'CMD_GOTO_CUE') {
    if (presenter.externalSyncLocked) return;
    const cueId = String(payload.cueId || '');
    const slideIndex = Number(payload.slideIndex || 0);
    const before = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;
    presenter.goto(cueId, slideIndex);
    const after = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;
    if (before !== after) {
      emitTrigger();
    }
    return;
  }

  if (msg.type === 'STAGE_ALERT') {
    presenter.showAlert(
      String(payload.level || 'info'),
      String(payload.message || ''),
      Number(payload.durationSec || 8),
    );
    broadcast('STAGE_ALERT', presenter.stageAlert);
    return;
  }

  if (msg.type === 'CMD_LIVE') {
    applyLive(payload);
    return;
  }

  if (msg.type === 'CMD_LOAD') {
    presenter.load(String(payload.name || ''));
    return;
  }

  if (msg.type === 'CMD_SAVE') {
    if (typeof payload.name === 'string' && safeCueName(payload.name)) {
      presenter.rename(safeCueName(payload.name) as string);
    }
    if (Array.isArray(payload.items)) {
      presenter.replaceItems(payload.items as Presenter['sheet']['items']);
    }
    presenter.save();
    return;
  }

  if (msg.type === 'CMD_LOCK') {
    presenter.setLock(Boolean(payload.locked));
    return;
  }

  if (msg.type === 'CMD_TRANSITION') {
    const value = payload.transition === 'fade' ? 'fade' : 'cut';
    presenter.setTransition(value);
    return;
  }

  if (msg.type === 'MEDIA_STATUS' || msg.type === 'CMD_MEDIA') {
    // 현장 화면이 재생 위치만 알려 줄 때는 재생·음량 조작과 구분합니다.
    if (msg.type === 'MEDIA_STATUS' || payload.report === true) {
      presenter.setMedia({
        currentTime: Number(payload.currentTime || 0),
        duration: Number(payload.duration || 0),
      });
      return;
    }
    presenter.setMedia({
      playing: payload.playing === undefined ? presenter.mediaPlayback.playing : Boolean(payload.playing),
      currentTime:
        payload.currentTime === undefined ? presenter.mediaPlayback.currentTime : Number(payload.currentTime),
      duration: payload.duration === undefined ? presenter.mediaPlayback.duration : Number(payload.duration),
      volume: payload.volume === undefined ? presenter.mediaPlayback.volume : Number(payload.volume),
      muted: payload.muted === undefined ? presenter.mediaPlayback.muted : Boolean(payload.muted),
    });
    return;
  }

  if (msg.type === 'CMD_TIMER') {
    const action = String(payload.action || '');
    if (action === 'start') presenter.startTimer(Number(payload.durationSec || 0));
    if (action === 'pause') presenter.pauseTimer();
    if (action === 'reset') presenter.resetTimer();
  }
}

function applyLive(payload: Record<string, unknown>): void {
  const action = String(payload.action || '');
  const before = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;

  if (action === 'goto') {
    presenter.goto(String(payload.cueId || ''), Number(payload.slideIndex || 0));
  } else if (action === 'next') {
    presenter.step(1);
  } else if (action === 'prev') {
    presenter.step(-1);
  } else if (action === 'layer') {
    const layer = payload.layer;
    if (layer === 'background' || layer === 'text' || layer === 'alert') {
      presenter.setLayer(layer, Boolean(payload.on));
    }
  } else if (action === 'items' && Array.isArray(payload.items)) {
    presenter.replaceItems(payload.items as Presenter['sheet']['items']);
  } else if (action === 'insert' && payload.item && typeof payload.item === 'object') {
    const item = payload.item as Presenter['sheet']['items'][number];
    const items = [...presenter.sheet.items];
    const at = payload.index === undefined ? items.length : Number(payload.index);
    items.splice(Math.max(0, Math.min(items.length, at)), 0, item);
    presenter.replaceItems(items);
  }

  const after = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;
  if (before !== after && (action === 'goto' || action === 'next' || action === 'prev')) {
    emitTrigger();
  }
}

function currentTrigger(): string {
  const item = presenter.sheet.items.find((row) => row.id === presenter.liveCueId);
  return item?.slides[presenter.liveSlideIndex]?.triggerValue || '';
}

function emitTrigger(): void {
  const snap = presenter.snapshot();
  const triggerValue = currentTrigger();
  broadcast('OUT_TRIGGER', {
    cueId: presenter.liveCueId,
    slideIndex: presenter.liveSlideIndex,
    title: snap.currentSlide?.cueTitle || '',
    section: snap.currentSlide?.section || '',
    triggerValue,
  });
  bridge.sendTrigger(triggerValue);
}

setInterval(() => {
  presenter.refreshTimer();
  presenter.clearExpiredAlert();
  if (presenter.timer.running || presenter.stageAlert) {
    broadcast('STATE_SYNC', presenter.snapshot());
  }
  const outputs = outputList();
  const changed = JSON.stringify(outputs) !== JSON.stringify(presenter.outputs);
  if (changed) publishState();
}, 1000);

setInterval(() => {
  broadcast('HEARTBEAT', { ok: true });
}, HEARTBEAT_MS);

server.listen(PORT, '0.0.0.0', () => {
  console.log(`서버가 ${PORT} 포트에서 기다립니다.`);
  void bridge.start();
});
