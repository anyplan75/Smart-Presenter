import { useEffect, useState } from 'react';

interface BridgeStatus {
  enabled: boolean;
  osc: string;
  oscPort: number;
  midi: string;
  midiInputs: string[];
  midiOutputs: string[];
  mapping: {
    enabled: boolean;
    osc: { listenPort: number; targets: { host: string; port: number }[] };
    midi: { inputName: string; outputName: string };
    inboundRules: Array<{
      id: string;
      source: 'osc' | 'midi';
      address?: string;
      midiType?: 'note' | 'cc' | 'pc';
      channel?: number;
      number?: number;
      action: string;
    }>;
    outboundRules: Array<{ id: string; triggerValue: string; kind: string; address?: string }>;
  };
  logs: Array<{ at: number; direction: 'in' | 'out' | 'blocked'; kind: string; text: string }>;
  learned: { source: string; address?: string; midiType?: string; channel?: number; number?: number } | null;
  learningUntil: number;
}

export default function BridgeModal({
  onClose,
  cues,
}: {
  onClose: () => void;
  cues: { id: string; title: string }[];
}) {
  const [status, setStatus] = useState<BridgeStatus | null>(null);
  const [address, setAddress] = useState('/presenter/next');
  const [action, setAction] = useState('next');
  const [cueId, setCueId] = useState(cues[0]?.id || '');

  const refresh = () => {
    void fetch('/api/bridge')
      .then((res) => res.json())
      .then((data: BridgeStatus) => setStatus(data));
  };

  useEffect(() => {
    refresh();
    const timer = window.setInterval(refresh, 700);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    const learned = status?.learned;
    if (!learned) return;
    if (learned.source === 'osc' && learned.address) setAddress(learned.address);
    if (learned.source === 'midi') {
      setAddress(`${learned.midiType || 'note'} ${learned.channel || 1} ${learned.number ?? 0}`);
    }
  }, [status?.learned]);

  const save = (mapping: BridgeStatus['mapping']) => {
    void fetch('/api/bridge', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(mapping),
    })
      .then((res) => res.json())
      .then((data: BridgeStatus) => setStatus(data));
  };

  if (!status) return null;
  const mapping = status.mapping;

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-16" onClick={onClose}>
      <div className="max-h-[80vh] w-[720px] overflow-auto rounded-xl border border-neutral-700 bg-neutral-950 p-4" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">외부 연동</h2>
          <button className="rounded border border-neutral-600 px-3 py-1" onClick={onClose}>
            닫기
          </button>
        </div>

        <label className="mb-3 flex items-center gap-2">
          <input
            type="checkbox"
            checked={mapping.enabled}
            onChange={(event) => save({ ...mapping, enabled: event.target.checked })}
          />
          브리지 켜기
        </label>

        <p className="mb-2 text-sm text-neutral-300">
          OSC 받기: {status.osc === 'listening' ? '켜짐' : status.osc === 'error' ? '오류' : '꺼짐'} · 포트 {status.oscPort}
        </p>
        <p className="mb-3 text-sm text-neutral-300">MIDI: {status.midi === 'ready' ? '사용 가능' : '장치 없음 또는 사용할 수 없음'}</p>

        <div className="mb-3 grid grid-cols-2 gap-2">
          <label className="text-sm">
            MIDI 입력
            <select
              className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2"
              value={mapping.midi.inputName}
              onChange={(event) => save({ ...mapping, midi: { ...mapping.midi, inputName: event.target.value } })}
            >
              <option value="">선택 안 함</option>
              {status.midiInputs.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
          <label className="text-sm">
            MIDI 출력
            <select
              className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2"
              value={mapping.midi.outputName}
              onChange={(event) => save({ ...mapping, midi: { ...mapping.midi, outputName: event.target.value } })}
            >
              <option value="">선택 안 함</option>
              {status.midiOutputs.map((name) => (
                <option key={name}>{name}</option>
              ))}
            </select>
          </label>
        </div>

        <div className="mb-3 rounded border border-neutral-800 p-3">
          <div className="mb-2 text-sm text-teal-300">받을 신호 규칙</div>
          <div className="flex gap-2">
            <input className="flex-1 rounded border border-neutral-700 bg-black px-2 py-2" value={address} onChange={(event) => setAddress(event.target.value)} />
            <select className="rounded border border-neutral-700 bg-black px-2" value={action} onChange={(event) => setAction(event.target.value)}>
              <option value="next">다음</option>
              <option value="prev">이전</option>
              <option value="blackout">블랙아웃</option>
              <option value="goto">큐 이동</option>
            </select>
            {action === 'goto' && (
              <select className="rounded border border-neutral-700 bg-black px-2" value={cueId} onChange={(event) => setCueId(event.target.value)}>
                {cues.map((cue) => (
                  <option key={cue.id} value={cue.id}>
                    {cue.title}
                  </option>
                ))}
              </select>
            )}
            <button
              className="rounded bg-neutral-800 px-3"
              onClick={() => {
                void fetch('/api/bridge/learn', { method: 'POST' }).then(() => refresh());
              }}
            >
              신호 듣기
            </button>
            <button
              className="rounded bg-teal-400 px-3 text-black"
              onClick={() => {
                const learned = status.learned;
                const rule = {
                  id: `rule-${Date.now()}`,
                  source: (learned?.source === 'midi' ? 'midi' : 'osc') as 'osc' | 'midi',
                  address: learned?.address || address,
                  midiType: learned?.midiType as 'note' | 'cc' | 'pc' | undefined,
                  channel: learned?.channel,
                  number: learned?.number,
                  action,
                  cueId: action === 'goto' ? cueId : undefined,
                  slideIndex: action === 'goto' ? 0 : undefined,
                };
                save({ ...mapping, inboundRules: [...mapping.inboundRules, rule] });
              }}
            >
              규칙 추가
            </button>
          </div>
          <p className="mt-2 text-xs text-neutral-400">
            {status.learningUntil > Date.now() ? '5초 동안 들어오는 첫 신호를 기다립니다.' : status.learned ? `들은 신호: ${status.learned.address || status.learned.midiType || ''}` : '신호 듣기를 누르면 다음 신호를 입력칸에 채울 준비를 합니다.'}
          </p>
          <ul className="mt-2 text-sm text-neutral-300">
            {mapping.inboundRules.map((rule) => (
              <li key={rule.id}>
                {rule.source} {rule.address || `${rule.midiType} ${rule.number}`} → {rule.action}
              </li>
            ))}
          </ul>
        </div>

        <div className="mb-2 flex items-center justify-between">
          <span className="text-sm text-neutral-300">최근 신호</span>
          <button
            className="rounded border border-neutral-600 px-3 py-1 text-sm"
            onClick={() => {
              void fetch('/api/bridge/test', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ kind: 'osc', address: '/presenter/test' }),
              }).then(() => refresh());
            }}
          >
            테스트 발송
          </button>
        </div>
        <ul className="max-h-48 overflow-auto rounded border border-neutral-800 p-2 text-sm">
          {status.logs.map((log) => (
            <li
              key={`${log.at}-${log.text}`}
              className={log.direction === 'in' ? 'text-sky-300' : log.direction === 'out' ? 'text-emerald-300' : 'text-neutral-500'}
            >
              {new Date(log.at).toLocaleTimeString('ko-KR', { hour12: false })} · {log.kind} · {log.text}
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
