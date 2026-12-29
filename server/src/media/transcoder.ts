import { spawn } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';

const require = createRequire(import.meta.url);
const ffmpegPath = require('ffmpeg-static') as string | null;
const ffprobeStatic = require('ffprobe-static') as { path: string };
import { MEDIA_DIR } from '../paths.js';
import { listMedia, type MediaFile } from '../media.js';

const INCOMING_DIR = path.join(MEDIA_DIR, '.incoming');
const THUMB_DIR = path.join(MEDIA_DIR, '.thumbs');
const VIDEO_EXT = new Set(['.mp4', '.mov', '.mkv', '.avi', '.wmv']);
const LIGHT_BITRATE = 8_000_000;

export interface PipelineFailure {
  name: string;
  error: string;
}

export interface PipelineStatus {
  active: boolean;
  done: number;
  total: number;
  percent: number;
  currentName: string;
  failures: PipelineFailure[];
}

type JobKind = 'ingest' | 'thumb';

interface Job {
  kind: JobKind;
  source: string;
  originalName: string;
}

type Listener = (event: 'status' | 'ready', payload: PipelineStatus | MediaFile) => void;

const queue: Job[] = [];
const listeners = new Set<Listener>();
let running = false;
let done = 0;
let total = 0;
let percent = 0;
let currentName = '';
const failures: PipelineFailure[] = [];

function ffmpegBin(): string {
  if (!ffmpegPath) throw new Error('내장 영상 변환기를 찾지 못했습니다.');
  return ffmpegPath;
}

function ffprobeBin(): string {
  if (!ffprobeStatic.path) throw new Error('내장 영상 분석기를 찾지 못했습니다.');
  return ffprobeStatic.path;
}

export function ensureMediaWorkDirs(): void {
  fs.mkdirSync(MEDIA_DIR, { recursive: true });
  fs.mkdirSync(INCOMING_DIR, { recursive: true });
  fs.mkdirSync(THUMB_DIR, { recursive: true });
}

export function incomingDir(): string {
  ensureMediaWorkDirs();
  return INCOMING_DIR;
}

export function thumbPathFor(mediaName: string): string {
  return path.join(THUMB_DIR, `${mediaName}.jpg`);
}

export function onPipeline(listener: Listener): void {
  listeners.add(listener);
}

export function pipelineStatus(): PipelineStatus {
  return {
    active: running || queue.length > 0,
    done,
    total,
    percent,
    currentName,
    failures: failures.slice(-8),
  };
}

function emit(event: 'status' | 'ready', payload: PipelineStatus | MediaFile): void {
  for (const listener of listeners) listener(event, payload);
}

function publish(): void {
  emit('status', pipelineStatus());
}

function safeStem(name: string): string {
  const base = path.basename(name).replace(/\.[^.]+$/, '');
  const cleaned = base.replace(/[^\w.\-가-힣 ()]/g, '_').trim();
  return cleaned || '배경영상';
}

function uniqueMp4Name(originalName: string): string {
  const stem = safeStem(originalName);
  let candidate = `${stem}.mp4`;
  let index = 2;
  while (fs.existsSync(path.join(MEDIA_DIR, candidate))) {
    candidate = `${stem}-${index}.mp4`;
    index += 1;
  }
  return candidate;
}

function run(bin: string, args: string[], onStdout?: (chunk: string) => void): Promise<void> {
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'pipe', 'pipe'] });
    let stderr = '';
    child.stdout.on('data', (buf: Buffer) => onStdout?.(buf.toString()));
    child.stderr.on('data', (buf: Buffer) => {
      stderr += buf.toString();
      if (stderr.length > 4000) stderr = stderr.slice(-4000);
    });
    child.on('error', reject);
    child.on('close', (code) => {
      if (code === 0) resolve();
      else reject(new Error(stderr.trim() || `변환기가 코드 ${code}로 끝났습니다.`));
    });
  });
}

interface ProbeInfo {
  codec: string;
  pixFmt: string;
  width: number;
  height: number;
  bitrate: number;
  duration: number;
  hasAudio: boolean;
}

async function probe(file: string): Promise<ProbeInfo> {
  const chunks: string[] = [];
  await run(
    ffprobeBin(),
    ['-v', 'error', '-print_format', 'json', '-show_format', '-show_streams', file],
    (text) => chunks.push(text),
  );
  const parsed = JSON.parse(chunks.join('')) as {
    format?: { bit_rate?: string; duration?: string };
    streams?: { codec_type?: string; codec_name?: string; pix_fmt?: string; width?: number; height?: number; bit_rate?: string }[];
  };
  const video = (parsed.streams || []).find((stream) => stream.codec_type === 'video');
  if (!video) throw new Error('영상 트랙이 없습니다.');
  const bitrate = Number(video.bit_rate || parsed.format?.bit_rate || 0);
  return {
    codec: String(video.codec_name || ''),
    pixFmt: String(video.pix_fmt || ''),
    width: Number(video.width || 0),
    height: Number(video.height || 0),
    bitrate: Number.isFinite(bitrate) ? bitrate : 0,
    duration: Number(parsed.format?.duration || 0),
    hasAudio: (parsed.streams || []).some((stream) => stream.codec_type === 'audio'),
  };
}

function canRegisterNow(originalName: string, info: ProbeInfo): boolean {
  const ext = path.extname(originalName).toLowerCase();
  if (ext !== '.mp4') return false;
  if (info.codec !== 'h264' || info.pixFmt !== 'yuv420p') return false;
  if (info.width > 1920 || info.height > 1080) return false;
  if (!info.hasAudio) return true;
  return info.bitrate > 0 && info.bitrate <= LIGHT_BITRATE;
}

async function makeThumb(videoFile: string, mediaName: string): Promise<void> {
  ensureMediaWorkDirs();
  const dest = thumbPathFor(mediaName);
  const tmp = `${dest}.part.jpg`;
  const args = (seek: string) => [
    '-y',
    '-ss',
    seek,
    '-i',
    videoFile,
    '-frames:v',
    '1',
    '-vf',
    'scale=320:-2',
    '-q:v',
    '5',
    tmp,
  ];
  try {
    // 요청대로 첫 1초 지점을 쓰고, 1초보다 짧은 영상만 맨 앞 장면을 씁니다.
    await run(ffmpegBin(), args('1'));
  } catch {
    await run(ffmpegBin(), args('0'));
  }
  fs.renameSync(tmp, dest);
}

async function transcode(source: string, dest: string, duration: number): Promise<void> {
  let seen = '';
  await run(
    ffmpegBin(),
    [
      '-y',
      '-i',
      source,
      '-vf',
      "scale='min(1920,iw)':'min(1080,ih)':force_original_aspect_ratio=decrease,scale=trunc(iw/2)*2:trunc(ih/2)*2",
      '-r',
      '30',
      '-an',
      '-c:v',
      'libx264',
      '-preset',
      'fast',
      '-crf',
      '24',
      '-pix_fmt',
      'yuv420p',
      '-movflags',
      '+faststart',
      '-progress',
      'pipe:1',
      '-nostats',
      dest,
    ],
    (chunk) => {
      seen += chunk;
      const lines = seen.split('\n');
      seen = lines.pop() || '';
      for (const line of lines) {
        const match = line.match(/^out_time_ms=(\d+)/);
        if (!match || duration <= 0) continue;
        const ratio = Math.min(0.99, Number(match[1]) / 1_000_000 / duration);
        percent = Math.max(percent, Math.round(ratio * 100));
        publish();
      }
    },
  );
}

function mediaFile(name: string): MediaFile {
  return {
    name,
    kind: 'video',
    url: `/media/${encodeURIComponent(name)}`,
    thumbUrl: `/media/thumbs/${encodeURIComponent(`${name}.jpg`)}`,
  };
}

async function ingest(job: Job): Promise<void> {
  const info = await probe(job.source);
  let finalName = '';
  if (canRegisterNow(job.originalName, info)) {
    finalName = uniqueMp4Name(job.originalName);
    fs.renameSync(job.source, path.join(MEDIA_DIR, finalName));
  } else {
    finalName = uniqueMp4Name(job.originalName);
    const dest = path.join(MEDIA_DIR, finalName);
    const partial = `${dest}.part.mp4`;
    try {
      await transcode(job.source, partial, info.duration);
      fs.renameSync(partial, dest);
    } catch (error) {
      fs.rmSync(partial, { force: true });
      throw error;
    } finally {
      fs.rmSync(job.source, { force: true });
    }
  }
  await makeThumb(path.join(MEDIA_DIR, finalName), finalName);
  emit('ready', mediaFile(finalName));
}

async function thumbOnly(job: Job): Promise<void> {
  const mediaName = path.basename(job.source);
  if (!fs.existsSync(thumbPathFor(mediaName))) {
    await makeThumb(job.source, mediaName);
  }
  emit('ready', mediaFile(mediaName));
}

async function pump(): Promise<void> {
  if (running) return;
  running = true;
  while (queue.length > 0) {
    const job = queue.shift();
    if (!job) break;
    currentName = job.originalName;
    percent = 0;
    publish();
    try {
      if (job.kind === 'thumb') await thumbOnly(job);
      else await ingest(job);
    } catch (error) {
      const message = error instanceof Error ? error.message : '영상을 처리하지 못했습니다.';
      failures.push({ name: job.originalName, error: '이 영상은 읽지 못했습니다. 다음 파일로 넘어갑니다.' });
      console.error(`배경 영상 처리 실패: ${job.originalName}: ${message}`);
      if (job.kind === 'ingest') fs.rmSync(job.source, { force: true });
    }
    done += 1;
    percent = 100;
    publish();
  }
  running = false;
  currentName = '';
  percent = 0;
  if (queue.length === 0) {
    done = 0;
    total = 0;
  }
  publish();
}

export function enqueueUpload(source: string, originalName: string): void {
  ensureMediaWorkDirs();
  if (total === 0) {
    done = 0;
    failures.length = 0;
  }
  total += 1;
  queue.push({ kind: 'ingest', source, originalName });
  publish();
  void pump();
}

export function isVideoUpload(name: string): boolean {
  return VIDEO_EXT.has(path.extname(name).toLowerCase());
}

// 이미 보관함에 있는 영상 가운데 썸네일이 없으면 뒤에서 만듭니다.
export function enqueueMissingThumbs(): void {
  ensureMediaWorkDirs();
  for (const file of listMedia()) {
    if (file.kind !== 'video') continue;
    if (fs.existsSync(thumbPathFor(file.name))) continue;
    if (total === 0) done = 0;
    total += 1;
    queue.push({ kind: 'thumb', source: path.join(MEDIA_DIR, file.name), originalName: file.name });
  }
  if (queue.length > 0) {
    publish();
    void pump();
  }
}
