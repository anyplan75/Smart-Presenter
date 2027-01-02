import { useEffect, useRef, useState } from 'react';
import { ImagePlus, Pause, Play, Plus, Save, Search } from 'lucide-react';
import { startBrowserSpeech } from '../ai/browserSpeech';
import { startLevelMeter } from '../ai/level';
import { loadAiSettings, saveAiSettings } from '../ai/settings';
import type { AiClientSettings, AiSuggestion } from '../ai/types';
import { startWhisperCapture } from '../ai/whisper';
import AiModal from './AiModal';
import BridgeModal from './BridgeModal';
import BulletinModal from './BulletinModal';
import LibraryModal from './LibraryModal';
import SearchModal from './SearchModal';
import SettingsModal, { loadWorshipUi, saveWorshipUi } from './SettingsModal';
import StylePanel from './StylePanel';
import { lyricsOf, newId, parseLyrics, PresenterSocket } from '../socket';
import type { CueItem, CueKind, GlobalStyle, MediaFile, MediaPipeline, PresenterState, Slide } from '../types';
import { defaultGlobalStyle, emptyState } from '../types';

function sectionColor(section: string): string {
  if (section.includes('후렴')) return '#f59e0b';
  if (section.includes('절')) return '#38bdf8';
  if (section.includes('브릿지') || section.includes('브리지')) return '#a78bfa';
  return '#525252';
}

function remain(playback: PresenterState['mediaPlayback']): string {
  const left = Math.max(0, (playback.duration || 0) - (playback.currentTime || 0));
  const m = Math.floor(left / 60);
  const s = Math.floor(left % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

function kindLabel(kind: CueKind, worshipOn: boolean): string {
  if (kind === 'media') return '미디어/영상';
  if (kind === 'title') return '제목/안내';
  if (kind === 'bible' && worshipOn) return '성경';
  return '자막/텍스트';
}

function typeValue(kind: CueKind): 'text' | 'media' | 'title' {
  if (kind === 'media') return 'media';
  if (kind === 'title') return 'title';
  return 'text';
}

function isSoundMediaCue(item: CueItem | undefined, media: MediaFile[]): boolean {
  if (!item || item.kind !== 'media' || !item.mediaFile) return false;
  const file = media.find((row) => row.name === item.mediaFile);
  if (file) return file.kind === 'video';
  return item.mediaFile.toLowerCase().endsWith('.mp4');
}

export default function OperatorApp() {
  const socketRef = useRef<PresenterSocket | null>(null);
  const [state, setState] = useState<PresenterState>(emptyState());
  const [connected, setConnected] = useState(false);
  const [mode, setMode] = useState<'prep' | 'live'>('prep');
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState('');
  const [bibleQ, setBibleQ] = useState('');
  const [bibleHits, setBibleHits] = useState<{ ref: string; text: string }[]>([]);
  const [media, setMedia] = useState<MediaFile[]>([]);
  const [pipeline, setPipeline] = useState<MediaPipeline | null>(null);
  const [dropActive, setDropActive] = useState(false);
  const [cueDropActive, setCueDropActive] = useState(false);
  const mediaInput = useRef<HTMLInputElement>(null);
  const cueMediaInput = useRef<HTMLInputElement>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [preview, setPreview] = useState<'main' | 'broadcast' | 'chroma'>('main');
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertText, setAlertText] = useState('');
  const [timerMin, setTimerMin] = useState('5');
  const [bridgeOpen, setBridgeOpen] = useState(false);
  const [triggerChoices, setTriggerChoices] = useState<string[]>([]);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiSettings, setAiSettings] = useState<AiClientSettings>(() => loadAiSettings());
  const [listening, setListening] = useState(false);
  const [level, setLevel] = useState(0);
  const [aiNote, setAiNote] = useState('');
  const [suggestion, setSuggestion] = useState<AiSuggestion | null>(null);
  const [scoreOn, setScoreOn] = useState(false);
  const [scoreNote, setScoreNote] = useState('스코어 연동 꺼짐');
  const [bulletinOpen, setBulletinOpen] = useState(false);
  const [libraryOpen, setLibraryOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [worshipOn, setWorshipOn] = useState(() => loadWorshipUi());
  const [lanOrigin, setLanOrigin] = useState('');
  const [styleTab, setStyleTab] = useState<'global' | 'item'>('global');
  const [libQ, setLibQ] = useState('');
  const [libHits, setLibHits] = useState<{ hymns: { title: string; text: string }[]; songs: { title: string; text: string }[] }>({
    hymns: [],
    songs: [],
  });
  const [editingEvent, setEditingEvent] = useState(false);
  const [eventDraft, setEventDraft] = useState('');
  const [editingTitle, setEditingTitle] = useState(false);
  const listenStop = useRef<(() => void) | null>(null);
  const dragId = useRef<string | null>(null);
  const digitBuf = useRef('');
  const digitTimer = useRef(0);

  const selected = state.items.find((item) => item.id === selectedId) || state.items[0] || null;

  const uploadBackgrounds = (list: FileList | File[] | null) => {
    const files = list ? [...list] : [];
    if (files.length === 0) return;
    const body = new FormData();
    for (const file of files) body.append('files', file);
    void fetch('/api/media', { method: 'POST', body })
      .then(() => window.setTimeout(refreshLists, 400))
      .catch(() => undefined);
  };

  const attachUploadedCueMedia = (list: FileList | File[] | null) => {
    const files = list ? [...list] : [];
    if (files.length === 0 || !selected) return;
    const firstName = files[0].name.replace(/\.[^.]+$/, '');
    uploadBackgrounds(files);
    window.setTimeout(() => {
      void fetch('/api/media')
        .then((res) => res.json())
        .then((data: { files: MediaFile[] }) => {
          const found =
            data.files.find((file) => file.name === files[0].name) ||
            data.files.find((file) => file.name.replace(/\.[^.]+$/, '').startsWith(firstName));
          if (found) updateSelected({ mediaFile: found.name, kind: 'media' });
        });
    }, 800);
  };

  useEffect(() => {
    const socket = new PresenterSocket('operator');
    socketRef.current = socket;
    const stop = socket.subscribe((next, ok) => {
      setState(next);
      setConnected(ok);
    });
    const stopEvent = socket.onEvent((type, payload) => {
      if (type === 'AI_SUGGESTION') setSuggestion((payload as AiSuggestion | null) || null);
      if (type === 'MEDIA_PIPELINE') setPipeline(payload as MediaPipeline);
      if (type === 'MEDIA_READY') refreshLists();
    });
    socket.connect();
    const scoreTimer = window.setInterval(() => {
      void fetch('/api/score')
        .then((res) => res.json())
        .then((status: { enabled?: boolean; note?: string; bar?: number | null; title?: string }) => {
          setScoreOn(Boolean(status.enabled));
          const bar = status.bar ? ` · ${status.bar}마디` : '';
          const title = status.title ? ` · ${status.title}` : '';
          setScoreNote(`${status.note || ''}${title}${bar}`);
        })
        .catch(() => undefined);
    }, 1000);
    void fetch('/api/ai/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bibleEnabled: loadAiSettings().bibleEnabled,
        lyricEnabled: loadAiSettings().lyricEnabled,
        threshold: loadAiSettings().threshold,
      }),
    }).catch(() => undefined);
    return () => {
      stop();
      stopEvent();
      window.clearInterval(scoreTimer);
      socket.close();
    };
  }, []);

  useEffect(() => {
    if (!selectedId && state.items[0]) setSelectedId(state.items[0].id);
  }, [state.items, selectedId]);

  useEffect(() => {
    if (selected) setDraft(lyricsOf(selected));
    setEditingTitle(false);
  }, [selected?.id]);

  const refreshLists = () => {
    void fetch('/api/media')
      .then((res) => res.json())
      .then((data: { files: MediaFile[]; pipeline?: MediaPipeline }) => {
        setMedia(data.files || []);
        if (data.pipeline) setPipeline(data.pipeline);
      });
    void fetch('/api/cuesheets')
      .then((res) => res.json())
      .then((data: { names: string[] }) => setSheets(data.names || []));
  };

  useEffect(() => {
    refreshLists();
    void fetch('/api/bridge')
      .then((res) => res.json())
      .then((data: { mapping?: { outboundRules?: { triggerValue: string }[] } }) => {
        setTriggerChoices((data.mapping?.outboundRules || []).map((rule) => rule.triggerValue).filter(Boolean));
      })
      .catch(() => undefined);
  }, [state.cueName]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (!worshipOn || !bibleQ.trim()) {
        setBibleHits([]);
        return;
      }
      void fetch(`/api/bibles/search?q=${encodeURIComponent(bibleQ.trim())}`)
        .then((res) => res.json())
        .then((data: { hits: { ref: string; text: string }[] }) => setBibleHits(data.hits || []));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [bibleQ, worshipOn]);

  const send = (type: string, payload: unknown = {}) => socketRef.current?.send(type, payload);

  const saveSheet = (items = state.items) => {
    send('CMD_SAVE', { name: state.cueName, items, globalStyle: state.globalStyle || defaultGlobalStyle() });
    window.setTimeout(refreshLists, 300);
  };

  const applyGlobal = (patch: Partial<GlobalStyle>) => {
    const globalStyle = { ...defaultGlobalStyle(), ...(state.globalStyle || {}), ...patch };
    setState((prev) => ({ ...prev, globalStyle, transition: globalStyle.transition }));
    send('CMD_STYLE', { globalStyle });
  };

  const updateSelected = (patch: Partial<CueItem>, lyrics?: string) => {
    if (!selected) return;
    const items = state.items.map((item) => {
      if (item.id !== selected.id) return item;
      const next = { ...item, ...patch };
      if (lyrics !== undefined) {
        const slides = parseLyrics(lyrics);
        next.slides = (slides.length > 0 ? slides : item.slides).map((slide, index) => ({
          ...slide,
          triggerValue: item.slides[index]?.triggerValue,
        }));
      }
      return next;
    });
    setState((prev) => ({ ...prev, items }));
    send('CMD_LIVE', { action: 'items', items });
  };

  const addKind = (kind: CueKind) => {
    const title = kind === 'media' ? '새 미디어' : kind === 'title' ? '새 안내' : kind === 'bible' ? '새 성경' : '새 자막';
    const item: CueItem = {
      id: newId('cue'),
      kind,
      title,
      style: kind === 'bible' ? 'scripture' : 'center',
      mediaFile: null,
      slides: [{ id: newId('slide'), section: '', text: kind === 'title' ? title : '내용을 입력하세요' }],
    };
    const items = [...state.items, item];
    setSelectedId(item.id);
    send('CMD_LIVE', { action: 'items', items });
  };

  const moveItem = (id: string, delta: number) => {
    const from = state.items.findIndex((row) => row.id === id);
    const to = from + delta;
    if (from < 0 || to < 0 || to >= state.items.length) return;
    const items = [...state.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    send('CMD_LIVE', { action: 'items', items });
  };

  const reorderTo = (targetId: string) => {
    const from = state.items.findIndex((row) => row.id === dragId.current);
    const to = state.items.findIndex((row) => row.id === targetId);
    if (from < 0 || to < 0 || from === to) return;
    const items = [...state.items];
    const [moved] = items.splice(from, 1);
    items.splice(to, 0, moved);
    send('CMD_LIVE', { action: 'items', items });
  };

  const clearAll = () => {
    if (!window.confirm('행사 순서표를 모두 비울까요? 이 동작은 되돌릴 수 없습니다.')) return;
    setSelectedId(null);
    send('CMD_LIVE', { action: 'items', items: [] });
  };

  const changeType = (value: 'text' | 'media' | 'title') => {
    if (!selected) return;
    if (value === 'media') {
      updateSelected({
        kind: 'media',
        style: 'center',
        slides: selected.slides.length > 0 ? selected.slides : [{ id: newId('slide'), section: '', text: selected.title }],
      });
      return;
    }
    if (value === 'title') {
      updateSelected({
        kind: 'title',
        style: 'center',
        slides: [{ id: selected.slides[0]?.id || newId('slide'), section: '', text: selected.title }],
      });
      setDraft(selected.title);
      return;
    }
    updateSelected({ kind: selected.kind === 'bible' ? 'bible' : 'song', style: selected.kind === 'bible' ? 'scripture' : 'center' });
  };

  const setSlides = (slides: Slide[]) => {
    updateSelected({ slides: slides.length > 0 ? slides : [{ id: newId('slide'), section: '', text: selected?.title || '내용' }] });
    setDraft(lyricsOf({ slides: slides.length > 0 ? slides : [{ section: '', text: selected?.title || '내용' }] }));
  };

  const applyEventName = () => {
    const name = eventDraft.trim();
    setEditingEvent(false);
    if (!name || name === state.cueName) return;
    send('CMD_SAVE', { name, items: state.items, globalStyle: state.globalStyle || defaultGlobalStyle() });
  };

  useEffect(() => {
    void fetch('/api/info')
      .then((res) => res.json())
      .then((info: { host?: string; port?: number }) => {
        if (!info.host || !info.port) return;
        setLanOrigin(`http://${info.host}:${info.port}`);
      })
      .catch(() => undefined);
  }, []);

  useEffect(() => {
    if (mode !== 'live') return;
    const onKey = (event: KeyboardEvent) => {
      const target = event.target as HTMLElement;
      const typing = target.tagName === 'INPUT' || target.tagName === 'TEXTAREA';
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearchOpen(true);
        return;
      }
      if (searchOpen && event.key === 'Escape') {
        setSearchOpen(false);
        return;
      }
      if (suggestion && event.key === 'Escape') {
        event.preventDefault();
        void dismissSuggestion();
        return;
      }
      if (suggestion && event.key === 'Enter' && event.shiftKey) {
        event.preventDefault();
        void acceptSuggestion();
        return;
      }
      if (typing || searchOpen) return;
      if (event.key === 'ArrowRight' || event.key === 'ArrowDown' || event.key === ' ') {
        event.preventDefault();
        send('CMD_LIVE', { action: 'next' });
      } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
        event.preventDefault();
        send('CMD_LIVE', { action: 'prev' });
      } else if (/^[0-9]$/.test(event.key)) {
        digitBuf.current += event.key;
        window.clearTimeout(digitTimer.current);
        digitTimer.current = window.setTimeout(() => {
          const num = Number(digitBuf.current);
          digitBuf.current = '';
          const cueSlides = state.items.find((item) => item.id === state.liveCueId)?.slides || [];
          if (num >= 1 && state.liveCueId && num <= cueSlides.length) {
            send('CMD_LIVE', { action: 'goto', cueId: state.liveCueId, slideIndex: num - 1 });
          }
        }, 450);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [mode, searchOpen, state.items, state.liveCueId, suggestion]);

  const previewSrc =
    preview === 'main'
      ? '/out/main?preview=1'
      : preview === 'broadcast'
        ? '/out/broadcast?preview=1'
        : '/out/broadcast?chroma=green&preview=1';

  const liveItem = state.items.find((item) => item.id === state.liveCueId);
  const showMediaControls = isSoundMediaCue(liveItem, media);

  const hearText = (text: string) => {
    const heard = text.trim();
    if (!heard) return;
    void fetch('/api/ai/hear', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: heard }),
    })
      .then((res) => res.json())
      .then((data: { suggestion: AiSuggestion | null }) => {
        if (data.suggestion) setSuggestion(data.suggestion);
      })
      .catch(() => setAiNote('추천을 받지 못했습니다.'));
  };

  const acceptSuggestion = async () => {
    if (!suggestion) return;
    await fetch('/api/ai/accept', { method: 'POST' });
    setSuggestion(null);
  };

  const dismissSuggestion = async () => {
    await fetch('/api/ai/clear', { method: 'POST' });
    setSuggestion(null);
  };

  const stopListening = () => {
    listenStop.current?.();
    listenStop.current = null;
    setListening(false);
    setLevel(0);
  };

  const startListening = async () => {
    stopListening();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: aiSettings.deviceId ? { deviceId: { exact: aiSettings.deviceId } } : true,
      });
      const stopMeter = startLevelMeter(stream, setLevel);
      let stopEngine: (() => void) | null = null;
      if (aiSettings.engine === 'local-whisper') {
        if (!aiSettings.whisperUrl.trim()) {
          stream.getTracks().forEach((track) => track.stop());
          stopMeter();
          setAiNote('로컬 인식 서버 주소를 먼저 넣어 주세요.');
          return;
        }
        stopEngine = startWhisperCapture(stream, aiSettings.whisperUrl.trim(), hearText, setAiNote).stop;
      } else {
        const speech = startBrowserSpeech(hearText, setAiNote);
        stopEngine = () => speech?.stop();
      }
      listenStop.current = () => {
        stopEngine?.();
        stopMeter();
        stream.getTracks().forEach((track) => track.stop());
      };
      setListening(true);
      setAiNote('');
    } catch {
      setAiNote('마이크를 열 수 없습니다. 텍스트 시뮬레이션은 그대로 쓸 수 있습니다.');
      setListening(false);
    }
  };

  const toggleScore = () => {
    void fetch('/api/score', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ enabled: !scoreOn }),
    })
      .then((res) => res.json())
      .then((status: { enabled?: boolean; note?: string }) => {
        setScoreOn(Boolean(status.enabled));
        setScoreNote(status.note || '');
      });
  };

  return (
    <div className="flex h-full flex-col bg-[#070707] text-neutral-100">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-4 py-3">
        <div className="flex rounded-lg bg-neutral-900 p-1">
          <button
            className={`rounded-md px-4 py-2 ${mode === 'prep' ? 'bg-teal-400 text-black' : ''}`}
            onClick={() => setMode('prep')}
          >
            준비 모드
          </button>
          <button
            className={`rounded-md px-4 py-2 ${mode === 'live' ? 'bg-amber-400 text-black' : ''}`}
            onClick={() => setMode('live')}
          >
            송출 모드
          </button>
        </div>
        {editingEvent ? (
          <input
            autoFocus
            className="min-w-48 rounded border border-teal-400 bg-black px-3 py-2"
            value={eventDraft}
            onChange={(event) => setEventDraft(event.target.value)}
            onBlur={applyEventName}
            onKeyDown={(event) => {
              if (event.key === 'Enter') applyEventName();
              if (event.key === 'Escape') setEditingEvent(false);
            }}
          />
        ) : (
          <button
            className="rounded px-2 py-1 text-left text-lg font-semibold tracking-wide hover:bg-neutral-900"
            title="클릭하면 행사 제목을 고칩니다"
            onClick={() => {
              setEventDraft(state.cueName || '행사');
              setEditingEvent(true);
            }}
          >
            {state.cueName || '행사 제목'}
          </button>
        )}
        {!connected && <span className="text-sm text-red-400">서버 연결 끊김</span>}
        <div className="ml-auto flex items-center gap-2">
          {mode === 'live' && (
            <button
              className={`rounded-lg px-4 py-2 font-bold ${state.externalSyncLocked ? 'bg-red-600 text-white' : 'bg-neutral-800'}`}
              onClick={() => send('CMD_LOCK', { locked: !state.externalSyncLocked })}
            >
              외부 신호 차단
            </button>
          )}
          <div className="flex items-center gap-1 rounded border border-neutral-700 px-2 py-1" title="타이머">
            <span className="text-sm text-neutral-400">타이머</span>
            <input
              className="w-10 rounded border border-neutral-700 bg-black px-1 py-1 text-sm"
              value={timerMin}
              onChange={(event) => setTimerMin(event.target.value)}
            />
            <span className="text-xs text-neutral-500">분</span>
            <button className="rounded bg-neutral-800 px-2 py-1" onClick={() => send('CMD_TIMER', { action: state.timer.running ? 'pause' : 'start', durationSec: Number(timerMin) * 60 })}>
              {state.timer.running ? <Pause size={14} /> : <Play size={14} />}
            </button>
            <button className="rounded bg-neutral-800 px-2 py-1 text-xs" onClick={() => send('CMD_TIMER', { action: 'reset' })}>
              초기화
            </button>
            <span className="w-12 text-right text-sm text-amber-300">
              {Math.floor(state.timer.remainingSec / 60)}:{String(state.timer.remainingSec % 60).padStart(2, '0')}
            </span>
          </div>
          <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={() => setSettingsOpen(true)}>
            ⚙ 설정
          </button>
        </div>
      </header>

      {mode === 'prep' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="grid min-h-0 flex-1 grid-cols-[25%_50%_25%]">
            <aside className="flex min-h-0 flex-col border-r border-neutral-800 p-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <h2 className="font-semibold text-teal-300">행사 순서표 (큐시트)</h2>
                <div className="flex items-center gap-1">
                  <button className="rounded bg-teal-400 px-2 py-1 text-xs font-semibold text-black" onClick={() => setBulletinOpen(true)}>
                    문서로 순서 생성
                  </button>
                  <button className="flex items-center gap-1 rounded bg-teal-400 px-2 py-1 text-sm text-black" onClick={() => saveSheet()}>
                    <Save size={14} /> 저장
                  </button>
                </div>
              </div>
              <div className="mb-2 flex gap-2">
                <select
                  className="min-w-0 flex-1 rounded border border-neutral-700 bg-black px-2 py-1"
                  value={state.cueName}
                  onChange={(event) => send('CMD_LOAD', { name: event.target.value })}
                >
                  {[state.cueName, ...sheets.filter((name) => name !== state.cueName)].map((name) => (
                    <option key={name}>{name}</option>
                  ))}
                </select>
                <button className="rounded border border-red-800 px-2 py-1 text-sm text-red-300" onClick={clearAll}>
                  전체 비우기
                </button>
              </div>
              <div className="mb-2 flex gap-2">
                <a
                  className="rounded border border-neutral-700 px-2 py-1 text-sm"
                  href={`/api/cuesheets/${encodeURIComponent(state.cueName)}`}
                  download={`${state.cueName}.json`}
                >
                  내보내기
                </a>
                <label className="cursor-pointer rounded border border-neutral-700 px-2 py-1 text-sm">
                  불러오기
                  <input
                    type="file"
                    accept="application/json"
                    className="hidden"
                    onChange={(event) => {
                      const file = event.target.files?.[0];
                      if (!file) return;
                      void file.text().then((text) => {
                        const data = JSON.parse(text) as { name?: string; items: CueItem[]; globalStyle?: GlobalStyle };
                        send('CMD_SAVE', {
                          name: data.name || file.name.replace(/\.json$/i, ''),
                          items: data.items,
                          globalStyle: data.globalStyle,
                        });
                      });
                      event.target.value = '';
                    }}
                  />
                </label>
              </div>
              <div className="mb-2 flex flex-wrap gap-1">
                <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('song')}>
                  <Plus size={14} className="inline" /> 자막/텍스트
                </button>
                <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('media')}>
                  + 미디어/영상
                </button>
                <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('title')}>
                  + 제목/안내
                </button>
                {worshipOn && (
                  <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('bible')}>
                    + 성경
                  </button>
                )}
              </div>
              <ul className="min-h-0 flex-1 overflow-auto">
                {state.items.map((item, index) => (
                  <li
                    key={item.id}
                    draggable
                    onDragStart={() => {
                      dragId.current = item.id;
                    }}
                    onDragOver={(event) => event.preventDefault()}
                    onDrop={() => reorderTo(item.id)}
                    className={`mb-1 cursor-grab rounded px-2 py-2 ${selected?.id === item.id ? 'bg-neutral-800' : 'bg-neutral-950'}`}
                    onClick={() => setSelectedId(item.id)}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="text-xs text-neutral-500">{kindLabel(item.kind, worshipOn)}</div>
                      <div className="flex items-center gap-1">
                        <button
                          className="rounded bg-neutral-800 px-1 text-xs"
                          onClick={(event) => {
                            event.stopPropagation();
                            moveItem(item.id, -1);
                          }}
                          disabled={index === 0}
                        >
                          ↑
                        </button>
                        <button
                          className="rounded bg-neutral-800 px-1 text-xs"
                          onClick={(event) => {
                            event.stopPropagation();
                            moveItem(item.id, 1);
                          }}
                          disabled={index === state.items.length - 1}
                        >
                          ↓
                        </button>
                        <button
                          className="text-xs text-neutral-500"
                          onClick={(event) => {
                            event.stopPropagation();
                            const items = state.items.filter((row) => row.id !== item.id);
                            send('CMD_LIVE', { action: 'items', items });
                          }}
                        >
                          삭제
                        </button>
                      </div>
                    </div>
                    <div className="flex items-center gap-2">
                      <span>{item.title}</span>
                      {item.unlinked && <span className="rounded bg-amber-500 px-1 text-xs text-black">미연결</span>}
                    </div>
                  </li>
                ))}
              </ul>
            </aside>

            <main className="flex min-h-0 flex-col p-4">
              <div className="mb-3 flex items-center gap-2">
                {editingTitle ? (
                  <input
                    autoFocus
                    className="min-w-0 flex-1 rounded border border-teal-400 bg-black px-3 py-2"
                    value={selected?.title || ''}
                    onChange={(event) => updateSelected({ title: event.target.value })}
                    onBlur={() => setEditingTitle(false)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter' || event.key === 'Escape') setEditingTitle(false);
                    }}
                    placeholder="제목"
                  />
                ) : (
                  <button
                    className="min-w-0 flex-1 rounded border border-neutral-700 bg-black px-3 py-2 text-left"
                    onClick={() => setEditingTitle(true)}
                    onDoubleClick={() => setEditingTitle(true)}
                  >
                    {selected?.title || '제목을 눌러 수정'}
                  </button>
                )}
                <select
                  className="rounded border border-neutral-700 bg-black px-2 py-2"
                  value={selected ? typeValue(selected.kind) : 'text'}
                  onChange={(event) => changeType(event.target.value as 'text' | 'media' | 'title')}
                >
                  <option value="text">자막/텍스트</option>
                  <option value="media">미디어/영상</option>
                  <option value="title">제목/안내</option>
                </select>
              </div>

              {selected?.kind === 'media' ? (
                <div
                  className={`flex min-h-0 flex-1 flex-col rounded border p-3 ${cueDropActive ? 'border-teal-300 bg-teal-950/30' : 'border-neutral-700'}`}
                  onDragOver={(event) => {
                    event.preventDefault();
                    setCueDropActive(true);
                  }}
                  onDragLeave={() => setCueDropActive(false)}
                  onDrop={(event) => {
                    event.preventDefault();
                    setCueDropActive(false);
                    const named = event.dataTransfer.getData('text/media-name');
                    if (named) {
                      updateSelected({ mediaFile: named, kind: 'media' });
                      return;
                    }
                    attachUploadedCueMedia(event.dataTransfer.files);
                  }}
                >
                  <p className="mb-2 text-sm text-neutral-400">영상이나 사진을 고르거나, 이 칸에 끌어다 놓아 연결·교체합니다.</p>
                  <button className="mb-3 rounded bg-teal-400 px-3 py-2 text-sm font-semibold text-black" onClick={() => cueMediaInput.current?.click()}>
                    로컬 파일 선택
                  </button>
                  <input
                    ref={cueMediaInput}
                    className="hidden"
                    type="file"
                    accept=".mp4,.mov,.mkv,.avi,.wmv,.jpg,.jpeg,.png,.webp,video/mp4,image/*"
                    onChange={(event) => {
                      attachUploadedCueMedia(event.target.files);
                      event.target.value = '';
                    }}
                  />
                  {selected.mediaFile ? (
                    <div className="rounded border border-amber-400 p-2">
                      <img
                        src={media.find((file) => file.name === selected.mediaFile)?.thumbUrl || `/media/${encodeURIComponent(selected.mediaFile)}`}
                        alt={selected.mediaFile}
                        className="mb-2 max-h-48 w-full object-contain"
                      />
                      <div className="truncate text-sm">{selected.mediaFile}</div>
                      <button className="mt-2 text-sm text-neutral-400" onClick={() => updateSelected({ mediaFile: null })}>
                        연결 빼기
                      </button>
                    </div>
                  ) : (
                    <p className="text-sm text-neutral-500">아직 연결된 파일이 없습니다.</p>
                  )}
                  <div className="mt-3 grid min-h-0 flex-1 grid-cols-3 gap-2 overflow-auto">
                    {media.map((file) => (
                      <button
                        key={file.name}
                        className={`overflow-hidden rounded border ${selected.mediaFile === file.name ? 'border-amber-400' : 'border-neutral-800'}`}
                        onClick={() => updateSelected({ mediaFile: file.name })}
                      >
                        <img src={file.thumbUrl || file.url} alt={file.name} className="h-16 w-full object-cover" />
                        <div className="truncate px-1 py-1 text-xs">{file.name}</div>
                      </button>
                    ))}
                  </div>
                </div>
              ) : selected?.kind === 'title' ? (
                <textarea
                  className="min-h-0 flex-1 resize-none rounded border border-neutral-700 bg-black p-3 leading-7"
                  value={selected.slides[0]?.text || selected.title}
                  onChange={(event) => {
                    const text = event.target.value;
                    updateSelected({
                      title: text.split('\n')[0] || selected.title,
                      slides: [{ id: selected.slides[0]?.id || newId('slide'), section: '', text }],
                    });
                  }}
                />
              ) : (
                <>
                  <p className="mb-2 text-sm text-neutral-400">빈 줄로 슬라이드가 나뉩니다. [1절] [후렴] 은 구역 꼬리표입니다.</p>
                  <textarea
                    className="h-28 shrink-0 resize-none rounded border border-neutral-700 bg-black p-2 leading-6"
                    value={draft}
                    onChange={(event) => {
                      setDraft(event.target.value);
                      updateSelected({}, event.target.value);
                    }}
                  />
                  <div className="mt-2 max-h-44 overflow-auto rounded border border-neutral-800 p-2">
                    <div className="mb-2 flex items-center justify-between">
                      <div className="text-sm text-teal-300">슬라이드</div>
                      <button
                        className="rounded bg-neutral-800 px-2 py-1 text-xs"
                        onClick={() => {
                          if (!selected) return;
                          setSlides([...selected.slides, { id: newId('slide'), section: '', text: '새 슬라이드' }]);
                        }}
                      >
                        + 슬라이드
                      </button>
                    </div>
                    {(selected?.slides || []).map((slide, index) => (
                      <div key={slide.id} className="mb-1 flex items-center gap-1 text-sm">
                        <span className="w-8 shrink-0 text-neutral-400">{index + 1}</span>
                        <input
                          className="h-6 min-w-0 flex-1 rounded border border-neutral-700 bg-black px-2 py-0 text-sm"
                          value={slide.text}
                          onChange={(event) => {
                            if (!selected) return;
                            const slides = selected.slides.map((row, rowIndex) =>
                              rowIndex === index ? { ...row, text: event.target.value } : row,
                            );
                            setSlides(slides);
                          }}
                        />
                        <select
                          title="외부 송신 꼬리표"
                          className="h-6 w-20 shrink-0 rounded border border-neutral-700 bg-black px-1 text-xs"
                          value={slide.triggerValue || ''}
                          onChange={(event) => {
                            if (!selected) return;
                            const slides = selected.slides.map((row, rowIndex) =>
                              rowIndex === index ? { ...row, triggerValue: event.target.value || undefined } : row,
                            );
                            setSlides(slides);
                          }}
                        >
                          <option value="">없음</option>
                          {triggerChoices.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                        <button
                          className="rounded bg-neutral-800 px-1 text-xs"
                          disabled={index === 0}
                          onClick={() => {
                            if (!selected) return;
                            const slides = [...selected.slides];
                            [slides[index - 1], slides[index]] = [slides[index], slides[index - 1]];
                            setSlides(slides);
                          }}
                        >
                          ↑
                        </button>
                        <button
                          className="rounded bg-neutral-800 px-1 text-xs"
                          disabled={!selected || index === selected.slides.length - 1}
                          onClick={() => {
                            if (!selected) return;
                            const slides = [...selected.slides];
                            [slides[index + 1], slides[index]] = [slides[index], slides[index + 1]];
                            setSlides(slides);
                          }}
                        >
                          ↓
                        </button>
                        <button
                          className="text-xs text-neutral-500"
                          onClick={() => {
                            if (!selected) return;
                            setSlides(selected.slides.filter((_, rowIndex) => rowIndex !== index));
                          }}
                        >
                          삭제
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}

              {worshipOn && (
                <div className="mt-3">
                  <div className="mb-1 flex items-center gap-2 text-sm text-teal-300">
                    <Search size={14} /> 찬송·찬양 빠른 검색
                  </div>
                  <input
                    className="mb-2 w-full rounded border border-neutral-700 bg-black px-3 py-2"
                    value={libQ}
                    onChange={(event) => {
                      const value = event.target.value;
                      setLibQ(value);
                      if (!value.trim()) {
                        setLibHits({ hymns: [], songs: [] });
                        return;
                      }
                      void fetch(`/api/library/search?q=${encodeURIComponent(value.trim())}`)
                        .then((res) => res.json())
                        .then((data: { hymns?: { title: string; text: string }[]; songs?: { title: string; text: string }[] }) =>
                          setLibHits({ hymns: data.hymns || [], songs: data.songs || [] }),
                        );
                    }}
                    placeholder="예: 305장 또는 샘플 찬양"
                  />
                  <div className="mb-2 max-h-20 overflow-auto text-sm">
                    {[...libHits.hymns, ...libHits.songs].map((hit) => (
                      <button
                        key={hit.title}
                        className="block w-full truncate py-1 text-left text-neutral-300"
                        onClick={() => {
                          setDraft(hit.text);
                          updateSelected({ title: hit.title, kind: 'song', unlinked: false }, hit.text);
                        }}
                      >
                        {hit.title}
                      </button>
                    ))}
                  </div>
                  <div className="mb-1 flex items-center gap-2 text-sm text-teal-300">
                    <Search size={14} /> 성경 빠른 검색
                  </div>
                  <input
                    className="w-full rounded border border-neutral-700 bg-black px-3 py-2"
                    value={bibleQ}
                    onChange={(event) => setBibleQ(event.target.value)}
                    placeholder="예: 시편 23:1"
                  />
                  <div className="mt-2 max-h-28 overflow-auto text-sm">
                    {bibleHits.map((hit) => (
                      <button
                        key={hit.ref}
                        className="block w-full truncate py-1 text-left text-neutral-300"
                        onClick={() => {
                          const text = `${hit.ref}\n${hit.text}`;
                          if (selected?.kind === 'bible') {
                            setDraft(text);
                            updateSelected({ title: hit.ref, kind: 'bible', style: 'scripture' }, text);
                            return;
                          }
                          const item: CueItem = {
                            id: newId('cue'),
                            kind: 'bible',
                            title: hit.ref,
                            style: 'scripture',
                            mediaFile: null,
                            slides: parseLyrics(text),
                          };
                          setSelectedId(item.id);
                          send('CMD_LIVE', { action: 'items', items: [...state.items, item] });
                        }}
                      >
                        {hit.ref} · {hit.text}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </main>

            <aside
              className={`min-h-0 overflow-auto border-l p-3 ${dropActive ? 'border-teal-300 bg-teal-950/30' : 'border-neutral-800'}`}
              onDragOver={(event) => {
                event.preventDefault();
                setDropActive(true);
              }}
              onDragLeave={() => setDropActive(false)}
              onDrop={(event) => {
                event.preventDefault();
                setDropActive(false);
                uploadBackgrounds(event.dataTransfer.files);
              }}
            >
              <StylePanel
                tab={styleTab}
                onTab={setStyleTab}
                globalStyle={state.globalStyle || defaultGlobalStyle()}
                selected={selected}
                media={media}
                onGlobal={applyGlobal}
                onItem={(patch) => updateSelected(patch)}
              />
              <h2 className="mb-2 mt-4 flex items-center gap-1 font-semibold text-teal-300">
                <ImagePlus size={16} /> 배경 보관함
              </h2>
              <button
                className="mb-2 w-full rounded bg-teal-400 px-2 py-2 text-sm font-semibold text-black"
                onClick={() => mediaInput.current?.click()}
              >
                + 배경 추가
              </button>
              <input
                ref={mediaInput}
                className="hidden"
                type="file"
                accept=".mp4,.mov,.mkv,.avi,.wmv,.jpg,.jpeg,.png,.webp,video/mp4,video/quicktime,image/*"
                multiple
                onChange={(event) => {
                  uploadBackgrounds(event.target.files);
                  event.target.value = '';
                }}
              />
              <p className="mb-2 text-xs text-neutral-500">썸네일을 누르면 선택한 항목에 적용됩니다. 파일을 이 칸에 끌어다 놓으면 보관함에 등록됩니다.</p>
              {media.length === 0 && <p className="text-sm text-neutral-500">data/media 폴더에 영상이나 사진을 넣으세요.</p>}
              <div className="grid grid-cols-2 gap-2">
                {media.map((file) => (
                  <div key={file.name} className="group relative">
                    <button
                      draggable
                      onDragStart={(event) => {
                        event.dataTransfer.setData('text/media-name', file.name);
                      }}
                      className={`w-full overflow-hidden rounded border ${
                        selected?.mediaFile === file.name || state.globalStyle?.backgroundMediaUrl === file.name
                          ? 'border-amber-400'
                          : 'border-neutral-800'
                      }`}
                      onClick={() => {
                        if (selected?.kind === 'media') updateSelected({ mediaFile: file.name });
                        else if (selected) updateSelected({ mediaFile: file.name });
                        else applyGlobal({ backgroundMediaUrl: file.name });
                      }}
                    >
                      <img src={file.thumbUrl || file.url} alt={file.name} className="h-20 w-full object-cover" />
                      <div className="truncate px-1 py-1 text-xs">{file.name}</div>
                    </button>
                    <button
                      type="button"
                      title="배경 삭제"
                      className="absolute right-1 top-1 hidden h-5 w-5 items-center justify-center rounded bg-black/80 text-sm text-white group-hover:flex"
                      onClick={(event) => {
                        event.stopPropagation();
                        if (!window.confirm(`'${file.name}' 배경을 지울까요? 파일과 썸네일이 함께 지워집니다.`)) return;
                        void fetch(`/api/media/${encodeURIComponent(file.name)}`, { method: 'DELETE' })
                          .then((res) => {
                            if (!res.ok) throw new Error('delete failed');
                            refreshLists();
                          })
                          .catch(() => undefined);
                      }}
                    >
                      ×
                    </button>
                  </div>
                ))}
              </div>
              {selected?.mediaFile && (
                <button className="mt-2 text-sm text-neutral-400" onClick={() => updateSelected({ mediaFile: null })}>
                  배경 빼기
                </button>
              )}
              {pipeline?.active && (
                <div className="fixed bottom-4 right-4 z-40 w-72 rounded border border-neutral-700 bg-neutral-900 px-3 py-2 text-xs shadow-lg">
                  배경 최적화 중 ({Math.min(pipeline.total, pipeline.done + 1)}/{pipeline.total}) — {pipeline.percent}%
                  <div className="mt-1 h-1.5 overflow-hidden rounded bg-neutral-800">
                    <div className="h-full bg-teal-400" style={{ width: `${pipeline.percent}%` }} />
                  </div>
                </div>
              )}
              {(pipeline?.failures || []).map((item) => (
                <p key={`${item.name}-${item.error}`} className="mt-1 text-xs text-amber-300">
                  {item.name}: {item.error}
                </p>
              ))}
            </aside>
          </div>
        </div>
      ) : (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex items-center gap-3 border-b border-neutral-800 px-4 py-2 text-sm text-neutral-400">
            <span>
              출력 {state.outputs.length}대
              {state.staleOutputCount > 0 && (
                <span className="ml-2 rounded bg-red-700 px-2 py-1 text-sm text-white">끊김 경고 {state.staleOutputCount}</span>
              )}
            </span>
            {worshipOn && (
              <div className="ml-auto flex items-center gap-2">
                <button
                  className={`rounded px-3 py-2 text-sm ${listening ? 'bg-teal-400 text-black' : 'border border-neutral-700'}`}
                  onClick={() => (listening ? stopListening() : void startListening())}
                >
                  {listening ? 'AI 듣기 끄기' : 'AI 듣기 켜기'}
                </button>
                <span className="inline-block h-2 w-16 overflow-hidden rounded bg-neutral-800" title="입력 크기">
                  <span className="block h-full bg-teal-300" style={{ width: `${Math.round(level * 100)}%` }} />
                </span>
              </div>
            )}
          </div>

          <div className="grid min-h-0 flex-1 grid-cols-[20%_50%_30%]">
            <aside className="min-h-0 overflow-auto border-r border-neutral-800 p-2">
              {state.items.map((item) => (
                <button
                  key={item.id}
                  className={`mb-1 block w-full rounded px-2 py-2 text-left ${item.id === state.liveCueId ? 'bg-amber-400 text-black' : 'bg-neutral-900'}`}
                  onClick={() => send('CMD_LIVE', { action: 'goto', cueId: item.id, slideIndex: 0 })}
                >
                  <div>{item.title}</div>
                  {item.kind === 'bible' && worshipOn && (
                    <div className={`truncate text-xs ${item.id === state.liveCueId ? 'text-black/70' : 'text-neutral-400'}`}>
                      {item.slides[0]?.text.split('\n').filter((line) => line !== item.title).join(' ') || item.slides[0]?.text}
                    </div>
                  )}
                </button>
              ))}
            </aside>

            <main className="min-h-0 overflow-auto p-3">
              <div className="mb-3 flex gap-2">
                <button className="rounded bg-neutral-800 px-4 py-2" onClick={() => send('CMD_LIVE', { action: 'prev' })}>
                  이전 장
                </button>
                <button className="rounded bg-amber-400 px-4 py-2 font-semibold text-black" onClick={() => send('CMD_LIVE', { action: 'next' })}>
                  다음 장
                </button>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {(liveItem?.slides || []).map((slide, index) => {
                  const active = state.liveCueId === liveItem?.id && state.liveSlideIndex === index;
                  const shown = slide.text.trim() || liveItem?.title || '';
                  return (
                    <button
                      key={slide.id}
                      className={`min-h-28 rounded border p-2 text-left ${active ? 'border-amber-400 bg-neutral-800' : 'border-neutral-800 bg-neutral-950'}`}
                      onClick={() => liveItem && send('CMD_LIVE', { action: 'goto', cueId: liveItem.id, slideIndex: index })}
                    >
                      <div className="mb-2 h-1.5 rounded" style={{ background: sectionColor(slide.section) }} />
                      <div className="text-xs text-neutral-400">
                        {index + 1} {slide.section}
                      </div>
                      <div className="line-clamp-3 whitespace-pre-wrap text-sm">{shown}</div>
                    </button>
                  );
                })}
              </div>
              <p className="mt-3 text-xs text-neutral-500">방향키·스페이스·숫자키로 이동합니다. Cmd+K 또는 Ctrl+K 로 즉석 검색.</p>
            </main>

            <aside className="flex min-h-0 flex-col gap-2 overflow-auto border-l border-neutral-800 p-3">
              <div className="flex gap-1">
                {(
                  [
                    ['main', '현장'],
                    ['broadcast', '방송'],
                    ['chroma', '크로마키'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    className={`flex-1 rounded py-1 text-sm ${preview === id ? 'bg-amber-400 text-black' : 'bg-neutral-900'}`}
                    onClick={() => setPreview(id)}
                  >
                    {label}
                  </button>
                ))}
              </div>
              <iframe title="미리보기" src={previewSrc} className="h-40 w-full rounded border border-neutral-800 bg-black" />

              <button
                className={`rounded-lg py-4 text-lg font-bold ${state.layers.background ? 'bg-neutral-800' : 'bg-sky-700'}`}
                onClick={() => send('CMD_LIVE', { action: 'layer', layer: 'background', on: !state.layers.background })}
              >
                1층 배경 끄기
              </button>
              <button
                className={`rounded-lg py-4 text-lg font-bold ${state.layers.text ? 'bg-neutral-800' : 'bg-sky-700'}`}
                onClick={() => send('CMD_LIVE', { action: 'layer', layer: 'text', on: !state.layers.text })}
              >
                2층 자막 끄기
              </button>
              <button
                className={`rounded-lg py-4 text-lg font-bold ${state.layers.alert ? 'bg-red-700' : 'bg-neutral-800'}`}
                onClick={() => send('CMD_LIVE', { action: 'layer', layer: 'alert', on: !state.layers.alert })}
              >
                3층 화면 가리기
              </button>

              {showMediaControls && (
                <div className="rounded border border-neutral-800 p-2">
                  <div className="mb-2 text-sm text-neutral-400">영상 제어 · 남은 시간 {remain(state.mediaPlayback)}</div>
                  <div className="flex gap-2">
                    <button
                      className="rounded bg-neutral-800 px-3 py-2"
                      onClick={() => send('CMD_MEDIA', { playing: !state.mediaPlayback.playing })}
                    >
                      {state.mediaPlayback.playing ? '일시정지' : '재생'}
                    </button>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={state.mediaPlayback.duration || 0}
                    step={0.1}
                    value={state.mediaPlayback.currentTime}
                    className="mt-2 w-full"
                    onChange={(event) => send('CMD_MEDIA', { currentTime: Number(event.target.value), playing: state.mediaPlayback.playing })}
                  />
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.05}
                    value={state.mediaPlayback.volume}
                    className="mt-2 w-full"
                    onChange={(event) => send('CMD_MEDIA', { volume: Number(event.target.value) })}
                  />
                </div>
              )}

              {worshipOn && (
                <div className="rounded border border-neutral-800 p-2 text-sm">
                  {suggestion ? (
                    <div className="rounded-lg border border-amber-400/60 bg-neutral-900 p-3 transition-all duration-300">
                      <div className="text-xs text-amber-300">AI 추천 대기</div>
                      <div className="mt-1 text-neutral-300">{suggestion.heard}</div>
                      <div className="mt-2 font-semibold">{suggestion.title}</div>
                      <div className="mt-1 whitespace-pre-wrap text-neutral-200">{suggestion.preview}</div>
                      <div className="mt-3 flex gap-2">
                        <button className="rounded bg-amber-400 px-3 py-2 text-black" onClick={() => void acceptSuggestion()}>
                          즉시 송출 (Shift+Enter)
                        </button>
                        <button className="rounded border border-neutral-600 px-3 py-2" onClick={() => void dismissSuggestion()}>
                          무시 (Esc)
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="text-neutral-500">{aiNote || 'AI 추천 대기 · 아직 후보가 없습니다.'}</div>
                  )}
                </div>
              )}

              <form
                onSubmit={(event) => {
                  event.preventDefault();
                  if (!alertText.trim()) return;
                  send('STAGE_ALERT', { level: 'warn', message: alertText.trim(), durationSec: 12 });
                  setAlertText('');
                }}
              >
                <input
                  className="w-full rounded border border-neutral-700 bg-black px-3 py-2"
                  value={alertText}
                  onChange={(event) => setAlertText(event.target.value)}
                  placeholder="무대 전달 · 엔터"
                />
              </form>
            </aside>
          </div>
        </div>
      )}

      {settingsOpen && (
        <SettingsModal
          worshipOn={worshipOn}
          onWorship={(on) => {
            saveWorshipUi(on);
            setWorshipOn(on);
            if (!on) stopListening();
          }}
          lanOrigin={lanOrigin}
          scoreOn={scoreOn}
          scoreNote={scoreNote}
          onScore={toggleScore}
          onOpenLibrary={() => setLibraryOpen(true)}
          onOpenBridge={() => setBridgeOpen(true)}
          onOpenAi={() => setAiOpen(true)}
          onClose={() => setSettingsOpen(false)}
        />
      )}

      {aiOpen && (
        <AiModal
          settings={aiSettings}
          onChange={(next) => {
            setAiSettings(next);
            saveAiSettings(next);
          }}
          onClose={() => setAiOpen(false)}
          onSimulate={(text) => {
            hearText(text);
            setAiOpen(false);
          }}
        />
      )}

      {bulletinOpen && (
        <BulletinModal
          onClose={() => setBulletinOpen(false)}
          onApplied={() => {
            refreshLists();
          }}
        />
      )}

      {libraryOpen && <LibraryModal onClose={() => setLibraryOpen(false)} />}

      {bridgeOpen && (
        <BridgeModal
          cues={state.items.map((item) => ({ id: item.id, title: item.title }))}
          onClose={() => setBridgeOpen(false)}
        />
      )}

      {searchOpen && (
        <SearchModal
          items={state.items}
          worshipOn={worshipOn}
          onClose={() => setSearchOpen(false)}
          onGo={(item) => {
            const items = [...state.items, item];
            send('CMD_LIVE', { action: 'items', items });
            window.setTimeout(() => send('CMD_LIVE', { action: 'goto', cueId: item.id, slideIndex: 0 }), 50);
            setSearchOpen(false);
          }}
          onInsert={(item) => {
            send('CMD_LIVE', { action: 'insert', item, index: state.items.length });
            setSearchOpen(false);
          }}
        />
      )}
    </div>
  );
}
