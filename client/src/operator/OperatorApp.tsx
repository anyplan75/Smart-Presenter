import { useEffect, useRef, useState } from 'react';
import {
  Copy,
  ImagePlus,
  Pause,
  Play,
  Plus,
  Save,
  Search,
  SkipBack,
} from 'lucide-react';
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
import StylePanel from './StylePanel';
import { lyricsOf, newId, parseLyrics, PresenterSocket } from '../socket';
import type { CueItem, GlobalStyle, MediaFile, MediaPipeline, PresenterState } from '../types';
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
  const mediaInput = useRef<HTMLInputElement>(null);
  const [sheets, setSheets] = useState<string[]>([]);
  const [preview, setPreview] = useState<'main' | 'broadcast' | 'chroma'>('main');
  const [searchOpen, setSearchOpen] = useState(false);
  const [alertText, setAlertText] = useState('');
  const [timerMin, setTimerMin] = useState('5');
  const [copied, setCopied] = useState('');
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
  const [lanOrigin, setLanOrigin] = useState('');
  const [styleTab, setStyleTab] = useState<'global' | 'item'>('global');
  const [libQ, setLibQ] = useState('');
  const [libHits, setLibHits] = useState<{ hymns: { title: string; text: string }[]; songs: { title: string; text: string }[] }>({
    hymns: [],
    songs: [],
  });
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
    void fetch('/api/media', { method: 'POST', body }).catch(() => undefined);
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
      if (!bibleQ.trim()) {
        setBibleHits([]);
        return;
      }
      void fetch(`/api/bibles/search?q=${encodeURIComponent(bibleQ.trim())}`)
        .then((res) => res.json())
        .then((data: { hits: { ref: string; text: string }[] }) => setBibleHits(data.hits || []));
    }, 150);
    return () => window.clearTimeout(timer);
  }, [bibleQ]);

  const send = (type: string, payload: unknown = {}) => socketRef.current?.send(type, payload);

  const saveSheet = (items = state.items) => {
    send('CMD_SAVE', { name: state.cueName, items, globalStyle: state.globalStyle || defaultGlobalStyle() });
    window.setTimeout(refreshLists, 300);
  };

  const applyGlobal = (patch: Partial<GlobalStyle>) => {
    const globalStyle = { ...(state.globalStyle || defaultGlobalStyle()), ...patch };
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

  const addKind = (kind: CueItem['kind']) => {
    const item: CueItem = {
      id: newId('cue'),
      kind,
      title: kind === 'song' ? '새 곡' : kind === 'bible' ? '새 성경' : '새 미디어',
      style: kind === 'bible' ? 'scripture' : 'center',
      mediaFile: null,
      slides: [{ id: newId('slide'), section: '', text: '내용을 입력하세요' }],
    };
    const items = [...state.items, item];
    setSelectedId(item.id);
    send('CMD_LIVE', { action: 'items', items });
  };

  const copyUrl = async (path: string, label: string) => {
    // 맥 앱은 127.0.0.1 로 열리므로, 다른 기기가 붙을 주소는 서버가 알려 준 랜 주소를 씁니다.
    const origin = lanOrigin || location.origin;
    const url = `${origin}${path}`;
    await navigator.clipboard.writeText(url);
    setCopied(label);
    window.setTimeout(() => setCopied(''), 1500);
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

  return (
    <div className="flex h-full flex-col bg-[#070707] text-neutral-100">
      <header className="flex items-center gap-3 border-b border-neutral-800 px-4 py-3">
        <strong className="text-lg tracking-wide">Smart Presenter</strong>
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
        <div className="ml-auto flex gap-2">
          {(
            [
              ['/out/main', '현장'],
              ['/out/broadcast', '방송'],
              ['/out/prompter', '프롬프터'],
            ] as const
          ).map(([path, label]) => (
            <button
              key={path}
              className="flex items-center gap-1 rounded border border-neutral-700 px-3 py-2 text-sm"
              onClick={() => void copyUrl(path, label)}
            >
              <Copy size={14} />
              {label} 주소
            </button>
          ))}
        </div>
        <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={() => setLibraryOpen(true)}>
          설정
        </button>
        <span className={`text-sm ${connected ? 'text-teal-300' : 'text-red-400'}`}>
          {connected ? '연결됨' : '서버 연결 끊김'}
        </span>
        {copied && <span className="text-sm text-amber-300">{copied} 주소 복사됨</span>}
      </header>
      {lanOrigin && (
        <div className="flex flex-wrap items-center gap-3 border-b border-neutral-800 px-4 py-2 text-sm text-neutral-300">
          <span>같은 와이파이 맥 주소 {lanOrigin.replace(/^http:\/\//, '')}</span>
          <button className="rounded border border-neutral-700 px-2 py-1" onClick={() => void copyUrl('/control', '조종')}>
            조종 주소 복사
          </button>
          <span className="text-neutral-500">{lanOrigin}/control</span>
        </div>
      )}

      {mode === 'prep' ? (
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="border-b border-neutral-800 px-4 py-2">
            <button className="rounded bg-teal-400 px-3 py-2 text-sm font-semibold text-black" onClick={() => setBulletinOpen(true)}>
              + 주보로 자동 생성
            </button>
          </div>
        <div className="grid min-h-0 flex-1 grid-cols-[25%_50%_25%]">
          <aside className="flex min-h-0 flex-col border-r border-neutral-800 p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-semibold text-teal-300">순서표</h2>
              <button className="flex items-center gap-1 rounded bg-teal-400 px-2 py-1 text-sm text-black" onClick={() => saveSheet()}>
                <Save size={14} /> 저장
              </button>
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
            <div className="mb-2 flex gap-1">
              <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('song')}>
                <Plus size={14} className="inline" /> 곡
              </button>
              <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('bible')}>
                성경
              </button>
              <button className="flex-1 rounded bg-neutral-800 py-1 text-sm" onClick={() => addKind('media')}>
                미디어
              </button>
            </div>
            <ul className="min-h-0 flex-1 overflow-auto">
              {state.items.map((item) => (
                <li
                  key={item.id}
                  draggable
                  onDragStart={() => {
                    dragId.current = item.id;
                  }}
                  onDragOver={(event) => event.preventDefault()}
                  onDrop={() => {
                    const from = state.items.findIndex((row) => row.id === dragId.current);
                    const to = state.items.findIndex((row) => row.id === item.id);
                    if (from < 0 || to < 0 || from === to) return;
                    const items = [...state.items];
                    const [moved] = items.splice(from, 1);
                    items.splice(to, 0, moved);
                    send('CMD_LIVE', { action: 'items', items });
                  }}
                  className={`mb-1 cursor-grab rounded px-2 py-2 ${selected?.id === item.id ? 'bg-neutral-800' : 'bg-neutral-950'}`}
                  onClick={() => setSelectedId(item.id)}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="text-xs text-neutral-500">{item.kind === 'song' ? '곡' : item.kind === 'bible' ? '성경' : '미디어'}</div>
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
                  <div className="flex items-center gap-2">
                    <span>{item.title}</span>
                    {item.unlinked && <span className="rounded bg-amber-500 px-1 text-xs text-black">미연결</span>}
                  </div>
                </li>
              ))}
            </ul>
          </aside>

          <main className="flex min-h-0 flex-col p-4">
            <input
              className="mb-2 rounded border border-neutral-700 bg-black px-3 py-2"
              value={selected?.title || ''}
              onChange={(event) => updateSelected({ title: event.target.value })}
              placeholder="제목"
            />
            <p className="mb-2 text-sm text-neutral-400">빈 줄로 슬라이드가 나뉩니다. [1절] [후렴] 은 구역 꼬리표입니다.</p>
            <textarea
              className="min-h-0 flex-1 resize-none rounded border border-neutral-700 bg-black p-3 leading-7"
              value={draft}
              onChange={(event) => {
                setDraft(event.target.value);
                updateSelected({}, event.target.value);
              }}
            />
            <div className="mt-3 max-h-28 overflow-auto">
              <div className="mb-1 text-sm text-teal-300">외부 송신 꼬리표</div>
              {(selected?.slides || []).map((slide, index) => (
                <label key={slide.id} className="mb-1 flex items-center gap-2 text-sm">
                  <span className="w-16 shrink-0 text-neutral-400">{index + 1}장</span>
                  <select
                    className="rounded border border-neutral-700 bg-black px-2 py-1"
                    value={slide.triggerValue || ''}
                    onChange={(event) => {
                      if (!selected) return;
                      const slides = selected.slides.map((row, rowIndex) =>
                        rowIndex === index ? { ...row, triggerValue: event.target.value || undefined } : row,
                      );
                      updateSelected({ slides });
                    }}
                  >
                    <option value="">없음</option>
                    {triggerChoices.map((value) => (
                      <option key={value}>{value}</option>
                    ))}
                  </select>
                </label>
              ))}
            </div>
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
                      // 고른 항목이 성경일 때만 덮어쓰고, 곡이면 새 성경 항목을 만듭니다.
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
              <ImagePlus size={16} /> 배경 미디어
            </h2>
            <button
              className="mb-2 w-full rounded bg-teal-400 px-2 py-2 text-sm font-semibold text-black"
              onClick={() => mediaInput.current?.click()}
            >
              + 배경 영상 추가
            </button>
            <input
              ref={mediaInput}
              className="hidden"
              type="file"
              accept=".mp4,.mov,.mkv,.avi,.wmv,video/mp4,video/quicktime"
              multiple
              onChange={(event) => {
                uploadBackgrounds(event.target.files);
                event.target.value = '';
              }}
            />
            <p className="mb-2 text-xs text-neutral-500">영상을 이 칸에 끌어다 놓으면 보관함에 등록됩니다.</p>
            {media.length === 0 && <p className="text-sm text-neutral-500">data/media 폴더에 영상이나 사진을 넣으세요.</p>}
            <div className="grid grid-cols-2 gap-2">
              {media.map((file) => (
                <button
                  key={file.name}
                  className={`overflow-hidden rounded border ${selected?.mediaFile === file.name ? 'border-amber-400' : 'border-neutral-800'}`}
                  onClick={() => updateSelected({ mediaFile: file.name })}
                >
                  <img
                    src={file.thumbUrl || file.url}
                    alt={file.name}
                    className="h-20 w-full object-cover"
                  />
                  <div className="truncate px-1 py-1 text-xs">{file.name}</div>
                </button>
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
          <div className="flex items-center gap-3 border-b border-neutral-800 px-4 py-3">
            <button
              className={`rounded-lg px-5 py-3 text-lg font-bold ${state.externalSyncLocked ? 'bg-red-600 text-white' : 'bg-neutral-800'}`}
              onClick={() => send('CMD_LOCK', { locked: !state.externalSyncLocked })}
            >
              외부 신호 차단
            </button>
            <span>
              출력 {state.outputs.length}대
              {state.staleOutputCount > 0 && (
                <span className="ml-2 rounded bg-red-700 px-2 py-1 text-sm">끊김 경고 {state.staleOutputCount}</span>
              )}
            </span>
            <div className="ml-auto flex items-center gap-2">
              <input
                className="w-16 rounded border border-neutral-700 bg-black px-2 py-1"
                value={timerMin}
                onChange={(event) => setTimerMin(event.target.value)}
              />
              <span className="text-sm">분</span>
              <button className="rounded bg-neutral-800 px-3 py-2" onClick={() => send('CMD_TIMER', { action: 'start', durationSec: Number(timerMin) * 60 })}>
                <Play size={16} />
              </button>
              <button className="rounded bg-neutral-800 px-3 py-2" onClick={() => send('CMD_TIMER', { action: 'pause' })}>
                <Pause size={16} />
              </button>
              <button className="rounded bg-neutral-800 px-3 py-2" onClick={() => send('CMD_TIMER', { action: 'reset' })}>
                <SkipBack size={16} />
              </button>
              <span className="w-16 text-right text-amber-300">
                {Math.floor(state.timer.remainingSec / 60)}:{String(state.timer.remainingSec % 60).padStart(2, '0')}
              </span>
              <button
                className={`rounded px-3 py-2 text-sm ${listening ? 'bg-teal-400 text-black' : 'border border-neutral-700'}`}
                onClick={() => (listening ? stopListening() : void startListening())}
              >
                {listening ? 'AI 듣기 끄기' : 'AI 듣기 켜기'}
              </button>
              <span className="inline-block h-2 w-16 overflow-hidden rounded bg-neutral-800" title="입력 크기">
                <span className="block h-full bg-teal-300" style={{ width: `${Math.round(level * 100)}%` }} />
              </span>
              <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={() => setAiOpen(true)}>
                AI 설정
              </button>
              <button
                className={`rounded px-3 py-2 text-sm ${scoreOn ? 'bg-amber-300 text-black' : 'border border-neutral-700'}`}
                onClick={() => {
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
                }}
              >
                {scoreOn ? '스코어 연동 끄기' : '스코어 연동 켜기'}
              </button>
              <span className="max-w-48 truncate text-xs text-neutral-400" title={scoreNote}>
                {scoreNote}
              </span>
              <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={() => setBridgeOpen(true)}>
                외부 연동
              </button>
              <button
                className="rounded border border-neutral-700 px-3 py-2 text-sm"
                onClick={() => send('CMD_TRANSITION', { transition: state.transition === 'cut' ? 'fade' : 'cut' })}
              >
                전환 {state.transition === 'cut' ? '즉시' : '겹침'}
              </button>
            </div>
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
                  {item.kind === 'bible' && (
                    <div className={`truncate text-xs ${item.id === state.liveCueId ? 'text-black/70' : 'text-neutral-400'}`}>
                      {item.slides[0]?.text.split('\n').filter((line) => line !== item.title).join(' ') || item.slides[0]?.text}
                    </div>
                  )}
                </button>
              ))}
            </aside>

            <main className="min-h-0 overflow-auto p-3">
              <div className="grid grid-cols-3 gap-2">
                {(liveItem?.slides || []).map((slide, index) => {
                  const active = state.liveCueId === liveItem?.id && state.liveSlideIndex === index;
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
                      <div className="line-clamp-3 whitespace-pre-wrap text-sm">{slide.text}</div>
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
