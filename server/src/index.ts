import express, { type Request } from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import os from 'node:os';
import { WebSocketServer, type WebSocket } from 'ws';
import multer from 'multer';
import { ensureSampleBible, listBibleFiles, searchBible } from './bibles.js';
import { ensureStarterCuesheet, listCuesheets, loadCuesheet, safeCueName } from './cues.js';
import { cleanExtractedText, draftFromBulletin, draftsToItems, extractText, HangulLockedError } from './importer/index.js';
import { ensureSampleHwpx } from './importer/sample-hwpx.js';
import { checkLicense } from './license.js';
import { libraryStatus, scanLibrary, searchLibrary, updateLibraryConfig } from './library/index.js';
import { ensureLibrarySamples } from './library/samples.js';
import { isImageUpload, listMedia, safeMediaName, saveUploadedImage } from './media.js';
import {
  enqueueMissingThumbs,
  enqueueUpload,
  incomingDir,
  isVideoUpload,
  onPipeline,
  pipelineStatus,
  thumbPathFor,
} from './media/transcoder.js';
import { CLIENT_DIST, MEDIA_DIR } from './paths.js';
import { Presenter } from './presenter.js';
import { wrap, type CueItem, type Envelope, type GlobalStyle } from './protocol.js';
import { newId, parseLyrics } from './slides.js';
import type { AiSuggestion } from './ai/types.js';
import { BridgeManager } from './bridge/BridgeManager.js';
import type { BridgeMapping } from './bridge/types.js';
import { SuggestionEngine } from './ai/SuggestionEngine.js';
import type { AiSettings } from './ai/types.js';
import { ScoreLink } from './score/ScoreLink.js';

const PORT = Number(process.env.PORT || 42900);
const HEARTBEAT_MS = 5000;
const STALE_MS = 15000;

ensureSampleBible();
ensureLibrarySamples();
scanLibrary();
void ensureSampleHwpx().catch(() => undefined);
const presenter = new Presenter(ensureStarterCuesheet());
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });
const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req: Request, _file: Express.Multer.File, cb: (error: Error | null, destination: string) => void) =>
      cb(null, incomingDir()),
    filename: (_req: Request, file: Express.Multer.File, cb: (error: Error | null, filename: string) => void) => {
      const ext = path.extname(file.originalname).toLowerCase() || '.bin';
      cb(null, `${Date.now()}-${Math.random().toString(36).slice(2, 8)}${ext}`);
    },
  }),
  limits: { fileSize: 2 * 1024 * 1024 * 1024, files: 40 },
});

function localIPv4(): string[] {
  const found: string[] = [];
  for (const list of Object.values(os.networkInterfaces())) {
    for (const net of list || []) {
      if (net.family === 'IPv4' && !net.internal) found.push(net.address);
    }
  }
  return found;
}
const bridge = new BridgeManager(presenter);
bridge.onSlideChange = () => emitTrigger();
const ai = new SuggestionEngine(presenter);
const score = new ScoreLink(presenter);
score.onFollow = () => emitTrigger();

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
app.use((req, res, next) => {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
  if (req.method === 'OPTIONS') {
    res.status(204).end();
    return;
  }
  next();
});
app.use(express.json({ limit: '20mb' }));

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

app.get('/api/ai/settings', (_req, res) => {
  res.json(ai.getSettings());
});

app.post('/api/ai/settings', (req, res) => {
  res.json(ai.setSettings(req.body as Partial<AiSettings>));
});

app.post('/api/ai/hear', (req, res) => {
  const suggestion = ai.hear(String(req.body?.text || ''));
  if (suggestion) broadcast('AI_SUGGESTION', suggestion);
  res.json({ suggestion });
});

app.post('/api/ai/clear', (_req, res) => {
  ai.clear();
  broadcast('AI_SUGGESTION', null);
  res.json({ ok: true });
});

app.post('/api/ai/accept', (_req, res) => {
  const suggestion = ai.current;
  if (!suggestion) {
    res.status(404).json({ error: '대기 중인 추천이 없습니다.' });
    return;
  }
  applySuggestion(suggestion);
  ai.clear();
  broadcast('AI_SUGGESTION', null);
  res.json({ ok: true });
});

app.post('/api/ai/whisper', async (req, res) => {
  const url = String(req.body?.url || '');
  if (!/^https?:\/\//.test(url)) {
    res.status(400).json({ error: '로컬 인식 주소가 올바르지 않습니다.' });
    return;
  }
  try {
    const audio = Buffer.from(String(req.body?.audio || ''), 'base64');
    const upstream = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': String(req.body?.mime || 'application/octet-stream') },
      body: audio,
    });
    const raw = await upstream.text();
    let text = raw;
    try {
      const parsed = JSON.parse(raw) as { text?: string; result?: string };
      text = parsed.text || parsed.result || raw;
    } catch {
      // 글자만 돌려주는 서버도 그대로 받습니다.
    }
    res.json({ text: String(text || '').trim() });
  } catch {
    res.status(502).json({ error: '로컬 인식 서버에 닿지 못했습니다.' });
  }
});

app.get('/api/score', (_req, res) => {
  res.json(score.status());
});

app.post('/api/score', (req, res) => {
  res.json(score.setEnabled(Boolean(req.body?.enabled)));
});

app.get('/api/health', (_req, res) => {
  const license = checkLicense();
  res.json({ ok: license.ok, license: license.reason });
});

app.get('/api/info', (_req, res) => {
  const ips = localIPv4();
  res.json({
    port: PORT,
    ips,
    host: ips[0] || '127.0.0.1',
    operator: `http://${ips[0] || '127.0.0.1'}:${PORT}/`,
  });
});

app.get('/api/library', (_req, res) => {
  res.json(libraryStatus());
});

app.post('/api/library', (req, res) => {
  res.json(updateLibraryConfig(req.body || {}));
});

app.post('/api/library/scan', (_req, res) => {
  scanLibrary();
  res.json(libraryStatus());
});

app.get('/api/library/search', (req, res) => {
  res.json(searchLibrary(String(req.query.q || '')));
});

app.post('/api/import/preview', upload.single('file'), async (req, res) => {
  try {
    const extracted = await extractText({
      text: typeof req.body?.text === 'string' ? req.body.text : undefined,
      filename: req.file?.originalname || String(req.body?.filename || ''),
      mime: req.file?.mimetype || String(req.body?.mime || ''),
      buffer: req.file?.buffer,
    });
    const text = cleanExtractedText(extracted.text);
    const drafted = draftFromBulletin(text);
    res.json({ text, kind: extracted.kind, ...drafted });
  } catch (error) {
    if (error instanceof HangulLockedError) {
      res.status(400).json({ error: error.message });
      return;
    }
    res.status(400).json({ error: '문서 글을 읽지 못했습니다. 파일 형식과 글자 인코딩을 확인해 주세요.' });
  }
});

app.post('/api/import/apply', (req, res) => {
  const drafts = Array.isArray(req.body?.drafts) ? req.body.drafts : [];
  const kept = drafts.filter((draft: { included?: boolean }) => draft.included !== false);
  const items = draftsToItems(kept);
  const mode = req.body?.mode === 'append' ? 'append' : 'replace';
  presenter.replaceItems(mode === 'append' ? [...presenter.sheet.items, ...items] : items);
  presenter.save();
  res.json({ items: presenter.sheet.items });
});

app.post('/api/import/items', (req, res) => {
  const items = Array.isArray(req.body?.items) ? (req.body.items as CueItem[]) : [];
  if (items.length === 0) {
    res.status(400).json({ error: '반영할 순서가 없습니다.' });
    return;
  }
  const mode = req.body?.mode === 'append' ? 'append' : 'replace';
  presenter.replaceItems(mode === 'append' ? [...presenter.sheet.items, ...items] : items);
  presenter.save();
  res.json({ items: presenter.sheet.items });
});

app.get('/api/media', (_req, res) => {
  res.json({ files: listMedia(), pipeline: pipelineStatus() });
});

// 배경 파일과 썸네일을 함께 지웁니다. 상위 폴더 이름은 받지 않습니다.
app.delete('/api/media/:name', (req, res) => {
  const name = safeMediaName(decodeURIComponent(req.params.name));
  if (!name) {
    res.status(400).json({ error: '지울 수 없는 파일 이름입니다.' });
    return;
  }
  const file = path.join(MEDIA_DIR, name);
  if (!fs.existsSync(file)) {
    res.status(404).json({ error: '배경 파일을 찾지 못했습니다.' });
    return;
  }
  fs.rmSync(file, { force: true });
  fs.rmSync(thumbPathFor(name), { force: true });
  const items = presenter.sheet.items.map((item) => (item.mediaFile === name ? { ...item, mediaFile: null } : item));
  presenter.replaceItems(items);
  if (presenter.sheet.globalStyle?.backgroundMediaUrl === name) {
    presenter.setGlobalStyle({ backgroundMediaUrl: null });
  }
  presenter.save();
  publishState();
  res.json({ files: listMedia() });
});

app.post('/api/media', mediaUpload.array('files', 40), (req, res) => {
  const files = Array.isArray(req.files) ? req.files : [];
  if (files.length === 0) {
    res.status(400).json({ error: '올릴 배경 영상이 없습니다.' });
    return;
  }
  const accepted: string[] = [];
  for (const file of files) {
    const original = path.basename(file.originalname || file.filename);
    if (isImageUpload(original)) {
      accepted.push(saveUploadedImage(file.path, original));
      continue;
    }
    if (!isVideoUpload(original)) {
      fs.rmSync(file.path, { force: true });
      continue;
    }
    enqueueUpload(file.path, original);
    accepted.push(original);
  }
  if (accepted.length === 0) {
    res.status(400).json({ error: 'mp4, mov, mkv, avi, wmv 영상과 jpg, png, webp 사진만 올릴 수 있습니다.' });
    return;
  }
  res.json({ accepted, pipeline: pipelineStatus() });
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

app.get('/media/thumbs/:name', (req, res) => {
  const name = path.basename(decodeURIComponent(req.params.name));
  if (!name.endsWith('.jpg') || name !== decodeURIComponent(req.params.name)) {
    res.status(400).end();
    return;
  }
  const mediaName = name.slice(0, -4);
  if (!safeMediaName(mediaName)) {
    res.status(400).end();
    return;
  }
  const file = thumbPathFor(mediaName);
  if (!fs.existsSync(file)) {
    res.status(404).end();
    return;
  }
  res.sendFile(file);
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
  // 개발 중에는 화면 요청을 Vite(42930)로 넘깁니다. 출력 주소는 42900 하나로 맞춥니다.
  app.use(async (req, res, next) => {
    if (req.path.startsWith('/api') || req.path.startsWith('/media') || req.path.startsWith('/ws')) {
      next();
      return;
    }
    try {
      const upstream = await fetch(`http://127.0.0.1:42930${req.originalUrl}`);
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
  send(socket, 'MEDIA_PIPELINE', pipelineStatus());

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
    if (payload.globalStyle && typeof payload.globalStyle === 'object') {
      presenter.setGlobalStyle(payload.globalStyle as Partial<GlobalStyle>);
    }
    if (Array.isArray(payload.items)) {
      presenter.replaceItems(payload.items as Presenter['sheet']['items']);
    }
    presenter.save();
    return;
  }

  if (msg.type === 'CMD_STYLE') {
    presenter.setGlobalStyle((payload.globalStyle || payload) as Partial<GlobalStyle>);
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

function applySuggestion(suggestion: AiSuggestion): void {
  const before = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;
  if (suggestion.kind === 'slide' && suggestion.cueId) {
    presenter.goto(suggestion.cueId, suggestion.slideIndex || 0);
  }
  if (suggestion.kind === 'bible') {
    const existing = presenter.sheet.items.find((item) => item.title === suggestion.title);
    if (existing) {
      presenter.goto(existing.id, 0);
    } else {
      const slides = parseLyrics(`${suggestion.title}\n${suggestion.preview}`);
      const item = {
        id: newId('cue'),
        kind: 'bible' as const,
        title: suggestion.title,
        style: 'scripture' as const,
        mediaFile: null,
        slides: slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: suggestion.preview }],
      };
      presenter.replaceItems([...presenter.sheet.items, item]);
      presenter.goto(item.id, 0);
    }
  }
  const after = `${presenter.liveCueId}:${presenter.liveSlideIndex}`;
  if (before !== after) emitTrigger();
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

onPipeline((event, payload) => {
  if (event === 'ready') broadcast('MEDIA_READY', payload);
  else broadcast('MEDIA_PIPELINE', payload);
});
enqueueMissingThumbs();

server.listen(PORT, '0.0.0.0', () => {
  console.log(`서버가 ${PORT} 포트에서 기다립니다.`);
  void bridge.start();
  score.start();
});
