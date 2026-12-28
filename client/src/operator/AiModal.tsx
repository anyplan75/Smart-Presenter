import { useEffect, useState } from 'react';
import { listAudioInputs, saveAiSettings } from '../ai/settings';
import type { AiClientSettings } from '../ai/types';

export default function AiModal({
  settings,
  onChange,
  onClose,
  onSimulate,
}: {
  settings: AiClientSettings;
  onChange: (next: AiClientSettings) => void;
  onClose: () => void;
  onSimulate: (text: string) => void;
}) {
  const [draft, setDraft] = useState(settings);
  const [devices, setDevices] = useState<{ id: string; label: string }[]>([]);
  const [sample, setSample] = useState('요한복음 삼장 십육절 보겠습니다');

  useEffect(() => {
    void listAudioInputs().then(setDevices);
  }, []);

  const update = (patch: Partial<AiClientSettings>) => {
    const next = { ...draft, ...patch };
    setDraft(next);
    onChange(next);
    saveAiSettings(next);
    void fetch('/api/ai/settings', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        bibleEnabled: next.bibleEnabled,
        lyricEnabled: next.lyricEnabled,
        threshold: next.threshold,
      }),
    });
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-16" onClick={onClose}>
      <div className="w-[640px] rounded-xl border border-neutral-700 bg-neutral-950 p-4" onClick={(event) => event.stopPropagation()}>
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-lg font-semibold">AI 설정</h2>
          <button className="rounded border border-neutral-600 px-3 py-1" onClick={onClose}>
            닫기
          </button>
        </div>

        <div className="mb-3 flex gap-2">
          <button
            className={`rounded px-3 py-2 ${draft.engine === 'browser' ? 'bg-teal-400 text-black' : 'bg-neutral-800'}`}
            onClick={() => update({ engine: 'browser' })}
          >
            브라우저 기본
          </button>
          <button
            className={`rounded px-3 py-2 ${draft.engine === 'local-whisper' ? 'bg-teal-400 text-black' : 'bg-neutral-800'}`}
            onClick={() => update({ engine: 'local-whisper' })}
          >
            로컬 Whisper
          </button>
        </div>

        <label className="mb-3 block text-sm">
          마이크 입력
          <select
            className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2"
            value={draft.deviceId}
            onChange={(event) => update({ deviceId: event.target.value })}
          >
            <option value="">기본 입력</option>
            {devices.map((device) => (
              <option key={device.id} value={device.id}>
                {device.label}
              </option>
            ))}
          </select>
        </label>

        {draft.engine === 'local-whisper' && (
          <label className="mb-3 block text-sm">
            로컬 인식 서버 주소
            <input
              className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2"
              value={draft.whisperUrl}
              onChange={(event) => update({ whisperUrl: event.target.value })}
              placeholder="http://127.0.0.1:8080/asr"
            />
          </label>
        )}

        <label className="mb-3 block text-sm">
          가사 맞춤 민감도 {draft.threshold.toFixed(2)}
          <input
            type="range"
            min={0.5}
            max={0.9}
            step={0.01}
            value={draft.threshold}
            className="mt-1 w-full"
            onChange={(event) => update({ threshold: Number(event.target.value) })}
          />
        </label>

        <label className="mb-2 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.bibleEnabled} onChange={(event) => update({ bibleEnabled: event.target.checked })} />
          성경 구절 찾기
        </label>
        <label className="mb-4 flex items-center gap-2 text-sm">
          <input type="checkbox" checked={draft.lyricEnabled} onChange={(event) => update({ lyricEnabled: event.target.checked })} />
          찬양 가사 따라가기
        </label>

        <div className="rounded border border-neutral-800 p-3">
          <div className="mb-2 text-sm text-teal-300">텍스트 시뮬레이션</div>
          <textarea
            className="h-20 w-full rounded border border-neutral-700 bg-black p-2"
            value={sample}
            onChange={(event) => setSample(event.target.value)}
          />
          <button
            className="mt-2 rounded bg-amber-400 px-3 py-2 text-black"
            onClick={() => onSimulate(sample)}
          >
            이 문장으로 추천 받기
          </button>
        </div>
      </div>
    </div>
  );
}
