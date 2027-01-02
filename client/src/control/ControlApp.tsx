import { useEffect, useMemo, useRef, useState } from 'react';
import { PresenterSocket } from '../socket';
import type { PresenterState } from '../types';
import { emptyState } from '../types';

function savedHost(): string {
  return localStorage.getItem('presenter-host') || '';
}

function normalizeHost(value: string): string {
  const trimmed = value.trim().replace(/\/$/, '');
  if (!trimmed) return '';
  if (/^https?:\/\//.test(trimmed)) return trimmed;
  return `http://${trimmed.includes(':') ? trimmed : `${trimmed}:42900`}`;
}

export default function ControlApp() {
  const wide = useMemo(() => window.innerWidth >= 768, []);
  const [hostInput, setHostInput] = useState(savedHost() || '127.0.0.1:42900');
  const [host, setHost] = useState(savedHost());
  const [state, setState] = useState<PresenterState>(emptyState());
  const [connected, setConnected] = useState(false);
  const [alertText, setAlertText] = useState('');
  const socketRef = useRef<PresenterSocket | null>(null);

  useEffect(() => {
    if (!host) return;
    const socket = new PresenterSocket('control', host);
    socketRef.current = socket;
    const stop = socket.subscribe((next, ok) => {
      setState(next);
      setConnected(ok);
    });
    socket.connect();
    return () => {
      stop();
      socket.close();
    };
  }, [host]);

  const send = (type: string, payload: unknown = {}) => socketRef.current?.send(type, payload);

  if (!host) {
    return (
      <div className="flex h-full flex-col justify-center bg-[#070707] p-6 text-neutral-100">
        <h1 className="mb-2 text-2xl font-bold">Smart Presenter 조종</h1>
        <p className="mb-4 text-sm text-neutral-400">같은 와이파이의 맥 본체 주소를 넣습니다. 출력 화면은 열지 않습니다.</p>
        <input
          className="mb-3 rounded border border-neutral-700 bg-black px-3 py-3"
          value={hostInput}
          onChange={(event) => setHostInput(event.target.value)}
          placeholder="예: 192.168.0.10:42900"
        />
        <button
          className="rounded bg-amber-400 py-3 font-bold text-black"
          onClick={() => {
            const next = normalizeHost(hostInput);
            localStorage.setItem('presenter-host', next);
            setHost(next);
          }}
        >
          맥 본체에 연결
        </button>
      </div>
    );
  }

  const live = state.items.find((item) => item.id === state.liveCueId);

  const buttons = (
    <div className={`grid gap-3 ${wide ? 'grid-cols-2' : 'grid-cols-1'}`}>
      <button className="rounded-xl bg-neutral-800 py-6 text-2xl font-bold" onClick={() => send('CMD_LIVE', { action: 'prev' })}>
        이전 슬라이드
      </button>
      <button className="rounded-xl bg-amber-400 py-6 text-2xl font-bold text-black" onClick={() => send('CMD_LIVE', { action: 'next' })}>
        다음 슬라이드
      </button>
      <button
        className={`rounded-xl py-6 text-2xl font-bold ${state.layers.alert ? 'bg-red-600' : 'bg-neutral-800'}`}
        onClick={() => send('CMD_LIVE', { action: 'layer', layer: 'alert', on: !state.layers.alert })}
      >
        블랙아웃
      </button>
      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (!alertText.trim()) return;
          send('STAGE_ALERT', { level: 'warn', message: alertText.trim(), durationSec: 12 });
          setAlertText('');
        }}
      >
        <input
          className="min-w-0 flex-1 rounded border border-neutral-700 bg-black px-3 py-4"
          value={alertText}
          onChange={(event) => setAlertText(event.target.value)}
          placeholder="무대 메시지 · 엔터"
        />
        <button className="rounded bg-teal-400 px-4 font-bold text-black">보내기</button>
      </form>
    </div>
  );

  return (
    <div className="flex h-full flex-col bg-[#070707] text-neutral-100">
      <header className="flex items-center justify-between border-b border-neutral-800 px-4 py-3">
        <strong>조종 {wide ? '아이패드' : '아이폰'}</strong>
        <span className={connected ? 'text-teal-300' : 'text-red-400'}>{connected ? '맥 연결됨' : '다시 연결 중'}</span>
        <button
          className="text-sm text-neutral-400"
          onClick={() => {
            localStorage.removeItem('presenter-host');
            setHost('');
          }}
        >
          주소 바꾸기
        </button>
      </header>
      {wide ? (
        <div className="grid min-h-0 flex-1 grid-cols-[28%_1fr]">
          <aside className="min-h-0 overflow-auto border-r border-neutral-800 p-3">
            {state.items.map((item) => (
              <button
                key={item.id}
                className={`mb-2 block w-full rounded px-3 py-3 text-left ${item.id === state.liveCueId ? 'bg-amber-400 text-black' : 'bg-neutral-900'}`}
                onClick={() => send('CMD_LIVE', { action: 'goto', cueId: item.id, slideIndex: 0 })}
              >
                {item.title}
              </button>
            ))}
          </aside>
          <main className="flex min-h-0 flex-col gap-4 overflow-auto p-4">
            <div className="rounded-xl bg-neutral-900 p-4">
              <div className="text-sm text-neutral-400">{live?.title || '대기'}</div>
              <div className="mt-2 whitespace-pre-wrap text-3xl font-semibold">{state.currentSlide?.text || ''}</div>
              <div className="mt-3 text-neutral-500">다음 · {state.nextSlide?.text || '없음'}</div>
            </div>
            {buttons}
          </main>
        </div>
      ) : (
        <main className="flex min-h-0 flex-1 flex-col gap-4 overflow-auto p-4">
          <div className="rounded-xl bg-neutral-900 p-4">
            <div className="text-sm text-neutral-400">{live?.title || '대기'}</div>
            <div className="mt-2 whitespace-pre-wrap text-2xl font-semibold">{state.currentSlide?.text || ''}</div>
          </div>
          {buttons}
        </main>
      )}
    </div>
  );
}
