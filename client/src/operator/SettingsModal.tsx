import { useEffect, useState } from 'react';
import { Copy } from 'lucide-react';

const WORSHIP_KEY = 'presenter-worship-ui';

export function loadWorshipUi(): boolean {
  try {
    return localStorage.getItem(WORSHIP_KEY) === '1';
  } catch {
    return false;
  }
}

export function saveWorshipUi(on: boolean): void {
  localStorage.setItem(WORSHIP_KEY, on ? '1' : '0');
}

export default function SettingsModal({
  worshipOn,
  onWorship,
  lanOrigin,
  scoreOn,
  scoreNote,
  onScore,
  onOpenLibrary,
  onOpenBridge,
  onOpenAi,
  onClose,
}: {
  worshipOn: boolean;
  onWorship: (on: boolean) => void;
  lanOrigin: string;
  scoreOn: boolean;
  scoreNote: string;
  onScore: () => void;
  onOpenLibrary: () => void;
  onOpenBridge: () => void;
  onOpenAi: () => void;
  onClose: () => void;
}) {
  const [copied, setCopied] = useState('');
  const [biblesPath, setBiblesPath] = useState('data/library/bibles');
  const [hymnsPath, setHymnsPath] = useState('data/library/hymns');
  const [songsPath, setSongsPath] = useState('data/library/songs');
  const [libNote, setLibNote] = useState('');

  useEffect(() => {
    void fetch('/api/library')
      .then((res) => res.json())
      .then((data: { config: { biblesPath: string; hymnsPath: string; songsPath: string }; hymnCount: number; songCount: number; bibleFiles: string[] }) => {
        setBiblesPath(data.config.biblesPath);
        setHymnsPath(data.config.hymnsPath);
        setSongsPath(data.config.songsPath);
        setLibNote(`성경 ${data.bibleFiles.length}개 · 찬송 ${data.hymnCount}곡 · 찬양 ${data.songCount}곡`);
      })
      .catch(() => setLibNote('폴더 설정을 읽지 못했습니다.'));
  }, []);

  const copyUrl = async (path: string, label: string) => {
    const origin = lanOrigin || location.origin;
    await navigator.clipboard.writeText(`${origin}${path}`);
    setCopied(label);
    window.setTimeout(() => setCopied(''), 1500);
  };

  const saveLibrary = async () => {
    const res = await fetch('/api/library', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ biblesPath, hymnsPath, songsPath }),
    });
    const data = (await res.json()) as { bibleFiles: string[]; hymnCount: number; songCount: number };
    setLibNote(`저장했습니다. 성경 ${data.bibleFiles.length}개 · 찬송 ${data.hymnCount}곡 · 찬양 ${data.songCount}곡`);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-start justify-center bg-black/70 pt-12" onClick={onClose}>
      <div
        className="max-h-[88vh] w-[640px] overflow-auto rounded-xl border border-neutral-700 bg-neutral-950 p-4"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-teal-300">설정</h2>
          <button className="rounded border border-neutral-600 px-3 py-1" onClick={onClose}>
            닫기
          </button>
        </div>

        <section className="mb-4 rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">모드 설정</h3>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={worshipOn}
              onChange={(event) => {
                saveWorshipUi(event.target.checked);
                onWorship(event.target.checked);
              }}
            />
            예배 전용 기능 표시
          </label>
          <p className="mt-2 text-xs text-neutral-500">꺼 두면 성경·찬송가 검색과 설교 음성 인식 버튼이 숨습니다. 기본은 꺼짐입니다.</p>
        </section>

        <section className="mb-4 rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">출력 주소</h3>
          {lanOrigin && <p className="mb-2 text-sm text-neutral-400">같은 와이파이 맥 주소 {lanOrigin.replace(/^http:\/\//, '')}</p>}
          <div className="flex flex-wrap gap-2">
            {(
              [
                ['/out/main', '현장'],
                ['/out/broadcast', '방송'],
                ['/out/prompter', '프롬프터'],
                ['/control', '조종'],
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
          {copied && <p className="mt-2 text-sm text-amber-300">{copied} 주소 복사됨</p>}
        </section>

        <section className="mb-4 rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">라이브러리 폴더</h3>
          <label className="mb-2 block text-sm">
            성경 폴더
            <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={biblesPath} onChange={(event) => setBiblesPath(event.target.value)} />
          </label>
          <label className="mb-2 block text-sm">
            찬송가 폴더
            <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={hymnsPath} onChange={(event) => setHymnsPath(event.target.value)} />
          </label>
          <label className="mb-2 block text-sm">
            찬양 폴더
            <input className="mt-1 w-full rounded border border-neutral-700 bg-black px-2 py-2" value={songsPath} onChange={(event) => setSongsPath(event.target.value)} />
          </label>
          <div className="flex gap-2">
            <button className="rounded bg-teal-400 px-3 py-2 text-sm text-black" onClick={() => void saveLibrary()}>
              폴더 저장
            </button>
            <button className="rounded border border-neutral-600 px-3 py-2 text-sm" onClick={onOpenLibrary}>
              자세히 보기
            </button>
          </div>
          {libNote && <p className="mt-2 text-sm text-neutral-400">{libNote}</p>}
        </section>

        <section className="mb-4 rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">외부 연동</h3>
          <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={onOpenBridge}>
            OSC / MIDI 설정
          </button>
        </section>

        <section className="mb-4 rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">AI 설정</h3>
          <button className="rounded border border-neutral-700 px-3 py-2 text-sm" onClick={onOpenAi}>
            음성 인식 설정
          </button>
        </section>

        <section className="rounded border border-neutral-800 p-3">
          <h3 className="mb-2 font-semibold">스코어 연동</h3>
          <button
            className={`rounded px-3 py-2 text-sm ${scoreOn ? 'bg-amber-300 text-black' : 'border border-neutral-700'}`}
            onClick={onScore}
          >
            {scoreOn ? '스코어 연동 끄기' : '스코어 연동 켜기'}
          </button>
          <p className="mt-2 text-xs text-neutral-500">{scoreNote || '기본은 꺼짐입니다.'}</p>
        </section>
      </div>
    </div>
  );
}
